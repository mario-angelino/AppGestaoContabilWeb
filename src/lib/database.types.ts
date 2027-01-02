export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      balancete: {
        Row: {
          ano: number
          dt_importacao: string | null
          id: number
          mes: number
          user_importacao: string | null
          vigencia_id: number
        }
        ComputedFields: never
        Insert: {
          ano: number
          dt_importacao?: string | null
          id?: number
          mes: number
          user_importacao?: string | null
          vigencia_id: number
        }
        Update: {
          ano?: number
          dt_importacao?: string | null
          id?: number
          mes?: number
          user_importacao?: string | null
          vigencia_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "balancete_vigencia_id_fkey"
            columns: ["vigencia_id"]
            isOneToOne: false
            referencedRelation: "plano_contas_vigencia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balancete_vigencia_id_fkey"
            columns: ["vigencia_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["vigencia_id"]
          },
          {
            foreignKeyName: "balancete_vigencia_id_fkey"
            columns: ["vigencia_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["vigencia_id"]
          },
          {
            foreignKeyName: "balancete_vigencia_id_fkey"
            columns: ["vigencia_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["vigencia_id"]
          },
        ]
      }
      balancete_itens: {
        Row: {
          balancete_id: number
          conta: string
          descricao: string
          id: number
          reduzido: number
          saldo_anterior: number
          saldo_atual: number
          val_credito: number
          val_debito: number
        }
        ComputedFields: never
        Insert: {
          balancete_id: number
          conta: string
          descricao: string
          id?: number
          reduzido: number
          saldo_anterior?: number
          saldo_atual?: number
          val_credito?: number
          val_debito?: number
        }
        Update: {
          balancete_id?: number
          conta?: string
          descricao?: string
          id?: number
          reduzido?: number
          saldo_anterior?: number
          saldo_atual?: number
          val_credito?: number
          val_debito?: number
        }
        Relationships: [
          {
            foreignKeyName: "balancete_itens_balancete_id_fkey"
            columns: ["balancete_id"]
            isOneToOne: false
            referencedRelation: "balancete"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balancete_itens_balancete_id_fkey"
            columns: ["balancete_id"]
            isOneToOne: false
            referencedRelation: "vw_balancete_periodo"
            referencedColumns: ["balancete_id"]
          },
          {
            foreignKeyName: "balancete_itens_balancete_id_fkey"
            columns: ["balancete_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["balancete_id"]
          },
        ]
      }
      bkp_class_papel_trabalho_20261218: {
        Row: {
          created_at: string | null
          desc_papel: string | null
          id: number | null
          sigla_papel: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_papel?: string | null
          id?: number | null
          sigla_papel?: string | null
        }
        Update: {
          created_at?: string | null
          desc_papel?: string | null
          id?: number | null
          sigla_papel?: string | null
        }
        Relationships: []
      }
      bkp_plano_contas_itens_papel_20261218: {
        Row: {
          id: number | null
          id_class_papel_trabalho: number | null
        }
        ComputedFields: never
        Insert: {
          id?: number | null
          id_class_papel_trabalho?: number | null
        }
        Update: {
          id?: number | null
          id_class_papel_trabalho?: number | null
        }
        Relationships: []
      }
      class_bp_dre: {
        Row: {
          created_at: string
          desc_bp_dre: string
          id: number
          id_class_dfc: number | null
          id_class_dmpl: number | null
          id_class_indicador: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desc_bp_dre: string
          id?: number
          id_class_dfc?: number | null
          id_class_dmpl?: number | null
          id_class_indicador?: number | null
        }
        Update: {
          created_at?: string
          desc_bp_dre?: string
          id?: number
          id_class_dfc?: number | null
          id_class_dmpl?: number | null
          id_class_indicador?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "class_bp_dre_id_class_dfc_fkey"
            columns: ["id_class_dfc"]
            isOneToOne: false
            referencedRelation: "class_dfc"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bp_dre_id_class_dmpl_fkey"
            columns: ["id_class_dmpl"]
            isOneToOne: false
            referencedRelation: "class_dmpl"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bp_dre_id_class_indicador_fkey"
            columns: ["id_class_indicador"]
            isOneToOne: false
            referencedRelation: "class_indicador"
            referencedColumns: ["id"]
          },
        ]
      }
      class_bp_dre_subgrupo: {
        Row: {
          id: number
          id_class_bp_dre: number
          id_class_subgrupo: number
          indice: number | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          id_class_bp_dre: number
          id_class_subgrupo: number
          indice?: number | null
        }
        Update: {
          id?: number
          id_class_bp_dre?: number
          id_class_subgrupo?: number
          indice?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "class_bp_dre_subgrupo_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bp_dre_subgrupo_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "class_bp_dre_subgrupo_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "class_subgrupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bp_dre_subgrupo_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["subgrupo_id"]
          },
        ]
      }
      class_dfc: {
        Row: {
          atividade: string
          created_at: string | null
          desc_dfc: string
          id: number
          sigla_dfc: string
          uso: string
        }
        ComputedFields: never
        Insert: {
          atividade: string
          created_at?: string | null
          desc_dfc: string
          id?: number
          sigla_dfc: string
          uso: string
        }
        Update: {
          atividade?: string
          created_at?: string | null
          desc_dfc?: string
          id?: number
          sigla_dfc?: string
          uso?: string
        }
        Relationships: []
      }
      class_dmpl: {
        Row: {
          created_at: string | null
          desc_dmpl: string
          fl_resultado: boolean
          id: number
          indice: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_dmpl: string
          fl_resultado?: boolean
          id?: number
          indice?: number
        }
        Update: {
          created_at?: string | null
          desc_dmpl?: string
          fl_resultado?: boolean
          id?: number
          indice?: number
        }
        Relationships: []
      }
      class_grupo: {
        Row: {
          created_at: string | null
          desc_grupo: string
          id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_grupo: string
          id?: number
        }
        Update: {
          created_at?: string | null
          desc_grupo?: string
          id?: number
        }
        Relationships: []
      }
      class_imobilizado: {
        Row: {
          created_at: string | null
          desc_imobilizado: string
          id: number
          indice: number
          taxa_depreciacao: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_imobilizado: string
          id?: number
          indice?: number
          taxa_depreciacao?: number | null
        }
        Update: {
          created_at?: string | null
          desc_imobilizado?: string
          id?: number
          indice?: number
          taxa_depreciacao?: number | null
        }
        Relationships: []
      }
      class_indicador: {
        Row: {
          created_at: string | null
          desc_indicador: string
          id: number
          nivel: number
          sigla_indicador: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_indicador: string
          id?: number
          nivel?: number
          sigla_indicador: string
        }
        Update: {
          created_at?: string | null
          desc_indicador?: string
          id?: number
          nivel?: number
          sigla_indicador?: string
        }
        Relationships: []
      }
      class_nota_explicativa: {
        Row: {
          created_at: string
          desc_ne: string
          id: number
          id_grupo_empresarial: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desc_ne: string
          id?: number
          id_grupo_empresarial: number
        }
        Update: {
          created_at?: string
          desc_ne?: string
          id?: number
          id_grupo_empresarial?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_nota_explicativa_id_grupo_empresarial_fkey"
            columns: ["id_grupo_empresarial"]
            isOneToOne: false
            referencedRelation: "grupo_empresarial"
            referencedColumns: ["id"]
          },
        ]
      }
      class_papel_trabalho: {
        Row: {
          created_at: string
          desc_papel: string
          id: number
          sigla_papel: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desc_papel: string
          id?: number
          sigla_papel: string
        }
        Update: {
          created_at?: string
          desc_papel?: string
          id?: number
          sigla_papel?: string
        }
        Relationships: []
      }
      class_subgrupo: {
        Row: {
          created_at: string
          desc_subgrupo: string
          id: number
          id_class_grupo: number
          sigla_subgrupo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desc_subgrupo: string
          id?: number
          id_class_grupo: number
          sigla_subgrupo: string
        }
        Update: {
          created_at?: string
          desc_subgrupo?: string
          id?: number
          id_class_grupo?: number
          sigla_subgrupo?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_subgrupo_id_class_grupo_fkey"
            columns: ["id_class_grupo"]
            isOneToOne: false
            referencedRelation: "class_grupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_subgrupo_id_class_grupo_fkey"
            columns: ["id_class_grupo"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["grupo_id"]
          },
        ]
      }
      df_campo_calculado: {
        Row: {
          created_at: string | null
          fl_indentado: boolean
          id: number
          nome: string
          tipo_df: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fl_indentado?: boolean
          id?: number
          nome: string
          tipo_df: string
        }
        Update: {
          created_at?: string | null
          fl_indentado?: boolean
          id?: number
          nome?: string
          tipo_df?: string
        }
        Relationships: []
      }
      df_campo_calculado_operando: {
        Row: {
          id: number
          id_campo_calculado: number
          id_campo_calculado_ref: number | null
          id_class_bp_dre: number | null
          sinal: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          id_campo_calculado: number
          id_campo_calculado_ref?: number | null
          id_class_bp_dre?: number | null
          sinal: number
        }
        Update: {
          id?: number
          id_campo_calculado?: number
          id_campo_calculado_ref?: number | null
          id_class_bp_dre?: number | null
          sinal?: number
        }
        Relationships: [
          {
            foreignKeyName: "df_campo_calculado_operando_id_campo_calculado_fkey"
            columns: ["id_campo_calculado"]
            isOneToOne: false
            referencedRelation: "df_campo_calculado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "df_campo_calculado_operando_id_campo_calculado_ref_fkey"
            columns: ["id_campo_calculado_ref"]
            isOneToOne: false
            referencedRelation: "df_campo_calculado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "df_campo_calculado_operando_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "df_campo_calculado_operando_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
        ]
      }
      dfc_ajuste: {
        Row: {
          ano_fim: number
          ano_inicio: number
          created_at: string | null
          descricao: string
          empresa_id: number
          id: number
          mes_fim: number
          mes_inicio: number
          ordem: number
          valor_financiamento: number
          valor_investimento: number
          valor_operacional: number
        }
        ComputedFields: never
        Insert: {
          ano_fim: number
          ano_inicio: number
          created_at?: string | null
          descricao: string
          empresa_id: number
          id?: number
          mes_fim: number
          mes_inicio: number
          ordem?: number
          valor_financiamento?: number
          valor_investimento?: number
          valor_operacional?: number
        }
        Update: {
          ano_fim?: number
          ano_inicio?: number
          created_at?: string | null
          descricao?: string
          empresa_id?: number
          id?: number
          mes_fim?: number
          mes_inicio?: number
          ordem?: number
          valor_financiamento?: number
          valor_investimento?: number
          valor_operacional?: number
        }
        Relationships: [
          {
            foreignKeyName: "dfc_ajuste_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dfc_ajuste_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "dfc_ajuste_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "dfc_ajuste_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      dmpl_movimentacao: {
        Row: {
          ano_fim: number
          ano_inicio: number
          atividade_dfc: string | null
          created_at: string | null
          descricao: string
          empresa_id: number
          id: number
          mes_fim: number
          mes_inicio: number
          ordem: number
        }
        ComputedFields: never
        Insert: {
          ano_fim: number
          ano_inicio: number
          atividade_dfc?: string | null
          created_at?: string | null
          descricao: string
          empresa_id: number
          id?: number
          mes_fim: number
          mes_inicio: number
          ordem?: number
        }
        Update: {
          ano_fim?: number
          ano_inicio?: number
          atividade_dfc?: string | null
          created_at?: string | null
          descricao?: string
          empresa_id?: number
          id?: number
          mes_fim?: number
          mes_inicio?: number
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "dmpl_movimentacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dmpl_movimentacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "dmpl_movimentacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "dmpl_movimentacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      dmpl_movimentacao_valor: {
        Row: {
          created_at: string | null
          id: number
          id_class_dmpl: number
          id_dmpl_movimentacao: number
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_class_dmpl: number
          id_dmpl_movimentacao: number
          valor: number
        }
        Update: {
          created_at?: string | null
          id?: number
          id_class_dmpl?: number
          id_dmpl_movimentacao?: number
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "dmpl_movimentacao_valor_id_class_dmpl_fkey"
            columns: ["id_class_dmpl"]
            isOneToOne: false
            referencedRelation: "class_dmpl"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dmpl_movimentacao_valor_id_dmpl_movimentacao_fkey"
            columns: ["id_dmpl_movimentacao"]
            isOneToOne: false
            referencedRelation: "dmpl_movimentacao"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa: {
        Row: {
          abreviacao: string
          cnpj: string | null
          cod_erp: number
          dt_cadastro: string | null
          fl_ativa: boolean | null
          fl_consolida: boolean | null
          fl_controlada: boolean | null
          fl_controladora: boolean | null
          id: number
          id_grupo_empresarial: number
          nome_logo: string | null
          razao_social: string
        }
        ComputedFields: never
        Insert: {
          abreviacao: string
          cnpj?: string | null
          cod_erp: number
          dt_cadastro?: string | null
          fl_ativa?: boolean | null
          fl_consolida?: boolean | null
          fl_controlada?: boolean | null
          fl_controladora?: boolean | null
          id?: number
          id_grupo_empresarial: number
          nome_logo?: string | null
          razao_social: string
        }
        Update: {
          abreviacao?: string
          cnpj?: string | null
          cod_erp?: number
          dt_cadastro?: string | null
          fl_ativa?: boolean | null
          fl_consolida?: boolean | null
          fl_controlada?: boolean | null
          fl_controladora?: boolean | null
          id?: number
          id_grupo_empresarial?: number
          nome_logo?: string | null
          razao_social?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_id_grupo_empresarial_fkey"
            columns: ["id_grupo_empresarial"]
            isOneToOne: false
            referencedRelation: "grupo_empresarial"
            referencedColumns: ["id"]
          },
        ]
      }
      grupo_empresarial: {
        Row: {
          created_at: string | null
          fl_ativo: boolean
          formatos_balancete: string[] | null
          id: number
          nome: string
          nome_logo: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fl_ativo?: boolean
          formatos_balancete?: string[] | null
          id?: number
          nome: string
          nome_logo?: string | null
        }
        Update: {
          created_at?: string | null
          fl_ativo?: boolean
          formatos_balancete?: string[] | null
          id?: number
          nome?: string
          nome_logo?: string | null
        }
        Relationships: []
      }
      nota_bpdre_item: {
        Row: {
          created_at: string | null
          id: number
          id_class_bp_dre: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_class_bp_dre: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_class_bp_dre?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_bpdre_item_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_bpdre_item_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "nota_bpdre_item_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_campo: {
        Row: {
          created_at: string | null
          descricao: string
          fl_linha_branco_depois: boolean
          id: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descricao: string
          fl_linha_branco_depois?: boolean
          id?: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          descricao?: string
          fl_linha_branco_depois?: boolean
          id?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_campo_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_campo_operando: {
        Row: {
          created_at: string | null
          fl_resultado_exercicio: boolean
          id: number
          id_class_bp_dre: number | null
          id_class_nota_explicativa: number | null
          id_nota_campo: number
          id_nota_campo_ref: number | null
          sinal: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fl_resultado_exercicio?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_class_nota_explicativa?: number | null
          id_nota_campo: number
          id_nota_campo_ref?: number | null
          sinal?: number
        }
        Update: {
          created_at?: string | null
          fl_resultado_exercicio?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_class_nota_explicativa?: number | null
          id_nota_campo?: number
          id_nota_campo_ref?: number | null
          sinal?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_campo_operando_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_campo_operando_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "nota_campo_operando_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "class_nota_explicativa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_campo_operando_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["nota_explicativa_id"]
          },
          {
            foreignKeyName: "nota_campo_operando_id_nota_campo_fkey"
            columns: ["id_nota_campo"]
            isOneToOne: false
            referencedRelation: "nota_campo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_campo_operando_id_nota_campo_ref_fkey"
            columns: ["id_nota_campo_ref"]
            isOneToOne: false
            referencedRelation: "nota_campo"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_detalhe: {
        Row: {
          created_at: string | null
          id: number
          id_class_bp_dre: number | null
          id_class_nota_explicativa: number | null
          id_class_subgrupo: number
          id_nota_explicativa_bp_dre: number
          id_nota_wrapper: number | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_class_bp_dre?: number | null
          id_class_nota_explicativa?: number | null
          id_class_subgrupo: number
          id_nota_explicativa_bp_dre: number
          id_nota_wrapper?: number | null
          titulo: string
        }
        Update: {
          created_at?: string | null
          id?: number
          id_class_bp_dre?: number | null
          id_class_nota_explicativa?: number | null
          id_class_subgrupo?: number
          id_nota_explicativa_bp_dre?: number
          id_nota_wrapper?: number | null
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "nota_detalhe_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "class_nota_explicativa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["nota_explicativa_id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "class_subgrupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["subgrupo_id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_detalhe_id_nota_wrapper_fkey"
            columns: ["id_nota_wrapper"]
            isOneToOne: false
            referencedRelation: "nota_wrapper"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_detalhe_conta: {
        Row: {
          conta: string
          id: number
          id_nota_detalhe: number
          id_nota_detalhe_item: number
        }
        ComputedFields: never
        Insert: {
          conta: string
          id?: number
          id_nota_detalhe: number
          id_nota_detalhe_item: number
        }
        Update: {
          conta?: string
          id?: number
          id_nota_detalhe?: number
          id_nota_detalhe_item?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_detalhe_conta_id_nota_detalhe_fkey"
            columns: ["id_nota_detalhe"]
            isOneToOne: false
            referencedRelation: "nota_detalhe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_detalhe_conta_item_fkey"
            columns: ["id_nota_detalhe_item", "id_nota_detalhe"]
            isOneToOne: false
            referencedRelation: "nota_detalhe_item"
            referencedColumns: ["id", "id_nota_detalhe"]
          },
        ]
      }
      nota_detalhe_item: {
        Row: {
          descricao: string
          id: number
          id_nota_detalhe: number
          ordem: number
        }
        ComputedFields: never
        Insert: {
          descricao: string
          id?: number
          id_nota_detalhe: number
          ordem?: number
        }
        Update: {
          descricao?: string
          id?: number
          id_nota_detalhe?: number
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_detalhe_item_id_nota_detalhe_fkey"
            columns: ["id_nota_detalhe"]
            isOneToOne: false
            referencedRelation: "nota_detalhe"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_explicativa_bp_dre: {
        Row: {
          ano: number
          created_at: string | null
          fl_agrupar: boolean
          fl_agrupar_ap: boolean
          fl_mostrar_sinais: boolean
          id: number
          id_class_bp_dre: number | null
          id_empresa: number
          mes: number
          numero_nota: number | null
          texto_antes: string | null
          texto_depois: string | null
          tipo: string
          titulo: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ano: number
          created_at?: string | null
          fl_agrupar?: boolean
          fl_agrupar_ap?: boolean
          fl_mostrar_sinais?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_empresa: number
          mes?: number
          numero_nota?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string | null
        }
        Update: {
          ano?: number
          created_at?: string | null
          fl_agrupar?: boolean
          fl_agrupar_ap?: boolean
          fl_mostrar_sinais?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_empresa?: number
          mes?: number
          numero_nota?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      nota_explicativa_bp_dre_itens: {
        Row: {
          created_at: string | null
          id: number
          id_class_nota_explicativa: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_class_nota_explicativa: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_class_nota_explicativa?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_explicativa_bp_dre_itens_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "class_nota_explicativa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_itens_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["nota_explicativa_id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_itens_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_explicativa_bp_dre_wrappers: {
        Row: {
          created_at: string | null
          id: number
          id_nota_explicativa_bp_dre: number
          id_nota_wrapper: number
          ordem: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre: number
          id_nota_wrapper: number
          ordem?: number | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre?: number
          id_nota_wrapper?: number
          ordem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_explicativa_bp_dre_variave_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_explicativa_bp_dre_wrappers_id_nota_wrapper_fkey"
            columns: ["id_nota_wrapper"]
            isOneToOne: false
            referencedRelation: "nota_wrapper"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_config: {
        Row: {
          created_at: string | null
          id_campo_receita_liquida: number | null
          id_nota_explicativa_bp_dre: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id_campo_receita_liquida?: number | null
          id_nota_explicativa_bp_dre: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id_campo_receita_liquida?: number | null
          id_nota_explicativa_bp_dre?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_config_id_campo_receita_liquida_fkey"
            columns: ["id_campo_receita_liquida"]
            isOneToOne: false
            referencedRelation: "df_campo_calculado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_invest_config_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: true
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_conta: {
        Row: {
          conta: string
          created_at: string | null
          id: number
          id_nota_invest_investida: number
          lado: string
        }
        ComputedFields: never
        Insert: {
          conta: string
          created_at?: string | null
          id?: number
          id_nota_invest_investida: number
          lado: string
        }
        Update: {
          conta?: string
          created_at?: string | null
          id?: number
          id_nota_invest_investida?: number
          lado?: string
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_conta_id_nota_invest_investida_fkey"
            columns: ["id_nota_invest_investida"]
            isOneToOne: false
            referencedRelation: "nota_invest_investida"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_investida: {
        Row: {
          created_at: string | null
          id: number
          id_empresa_investida: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_empresa_investida: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_empresa_investida?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_investida_id_empresa_investida_fkey"
            columns: ["id_empresa_investida"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_invest_investida_id_empresa_investida_fkey"
            columns: ["id_empresa_investida"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "nota_invest_investida_id_empresa_investida_fkey"
            columns: ["id_empresa_investida"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "nota_invest_investida_id_empresa_investida_fkey"
            columns: ["id_empresa_investida"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "nota_invest_investida_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_subnota: {
        Row: {
          created_at: string | null
          id: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
          texto_antes: string | null
          texto_depois: string | null
          tipo: string
          titulo: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo: string
          titulo?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_subnota_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_valor_mensal: {
        Row: {
          ano: number
          created_at: string | null
          id: number
          id_nota_invest_investida: number
          mes: number
          tipo: string
          updated_at: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          ano: number
          created_at?: string | null
          id?: number
          id_nota_invest_investida: number
          mes: number
          tipo: string
          updated_at?: string | null
          valor?: number
        }
        Update: {
          ano?: number
          created_at?: string | null
          id?: number
          id_nota_invest_investida?: number
          mes?: number
          tipo?: string
          updated_at?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_valor_mensal_id_nota_invest_investida_fkey"
            columns: ["id_nota_invest_investida"]
            isOneToOne: false
            referencedRelation: "nota_invest_investida"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_wrapper: {
        Row: {
          created_at: string | null
          descricao: string
          id: number
          id_nota_invest_subnota: number
          ordem: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descricao: string
          id?: number
          id_nota_invest_subnota: number
          ordem?: number | null
        }
        Update: {
          created_at?: string | null
          descricao?: string
          id?: number
          id_nota_invest_subnota?: number
          ordem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_wrapper_id_nota_invest_subnota_fkey"
            columns: ["id_nota_invest_subnota"]
            isOneToOne: false
            referencedRelation: "nota_invest_subnota"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_invest_wrapper_item: {
        Row: {
          id: number
          id_nota_invest_investida: number
          id_nota_invest_wrapper: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          id_nota_invest_investida: number
          id_nota_invest_wrapper: number
        }
        Update: {
          id?: number
          id_nota_invest_investida?: number
          id_nota_invest_wrapper?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_invest_wrapper_item_id_nota_invest_investida_fkey"
            columns: ["id_nota_invest_investida"]
            isOneToOne: false
            referencedRelation: "nota_invest_investida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_invest_wrapper_item_id_nota_invest_wrapper_fkey"
            columns: ["id_nota_invest_wrapper"]
            isOneToOne: false
            referencedRelation: "nota_invest_wrapper"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_pl_config: {
        Row: {
          created_at: string | null
          id_class_ref_capital: number | null
          id_nota_explicativa_bp_dre: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id_class_ref_capital?: number | null
          id_nota_explicativa_bp_dre: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id_class_ref_capital?: number | null
          id_nota_explicativa_bp_dre?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_pl_config_id_class_ref_capital_fkey"
            columns: ["id_class_ref_capital"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_pl_config_id_class_ref_capital_fkey"
            columns: ["id_class_ref_capital"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "nota_pl_config_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: true
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_pl_linha: {
        Row: {
          conta: string
          created_at: string | null
          id: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
          percentual: number
          quotas: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          conta: string
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
          percentual?: number
          quotas?: number
          updated_at?: string | null
        }
        Update: {
          conta?: string
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
          percentual?: number
          quotas?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_pl_linha_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_pl_subnota: {
        Row: {
          created_at: string | null
          id: number
          id_nota_explicativa_bp_dre: number
          ordem: number | null
          texto_antes: string | null
          texto_depois: string | null
          tipo: string
          titulo: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre: number
          ordem?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo: string
          titulo?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          id_nota_explicativa_bp_dre?: number
          ordem?: number | null
          texto_antes?: string | null
          texto_depois?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_pl_subnota_id_nota_explicativa_bp_dre_fkey"
            columns: ["id_nota_explicativa_bp_dre"]
            isOneToOne: false
            referencedRelation: "nota_explicativa_bp_dre"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_wrapper: {
        Row: {
          created_at: string | null
          descricao: string
          id: number
          id_grupo_empresarial: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descricao: string
          id?: number
          id_grupo_empresarial: number
        }
        Update: {
          created_at?: string | null
          descricao?: string
          id?: number
          id_grupo_empresarial?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_wrapper_id_grupo_empresarial_fkey"
            columns: ["id_grupo_empresarial"]
            isOneToOne: false
            referencedRelation: "grupo_empresarial"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_wrapper_operando: {
        Row: {
          id: number
          id_class_nota_explicativa: number
          id_nota_wrapper: number
          sinal: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          id_class_nota_explicativa: number
          id_nota_wrapper: number
          sinal: number
        }
        Update: {
          id?: number
          id_class_nota_explicativa?: number
          id_nota_wrapper?: number
          sinal?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_variavel_operando_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "class_nota_explicativa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_variavel_operando_id_class_nota_explicativa_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["nota_explicativa_id"]
          },
          {
            foreignKeyName: "nota_wrapper_operando_id_nota_wrapper_fkey"
            columns: ["id_nota_wrapper"]
            isOneToOne: false
            referencedRelation: "nota_wrapper"
            referencedColumns: ["id"]
          },
        ]
      }
      OLD_conta_natureza: {
        Row: {
          created_at: string | null
          desc_natureza: string | null
          id: number
          id_conta_grupo: number
          sigla_natureza: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          desc_natureza?: string | null
          id?: number
          id_conta_grupo: number
          sigla_natureza?: string | null
        }
        Update: {
          created_at?: string | null
          desc_natureza?: string | null
          id?: number
          id_conta_grupo?: number
          sigla_natureza?: string | null
        }
        Relationships: []
      }
      plano_contas: {
        Row: {
          descricao: string | null
          dt_criacao: string | null
          id: number
          id_grupo_empresarial: number
          nome: string
        }
        ComputedFields: never
        Insert: {
          descricao?: string | null
          dt_criacao?: string | null
          id?: number
          id_grupo_empresarial: number
          nome: string
        }
        Update: {
          descricao?: string | null
          dt_criacao?: string | null
          id?: number
          id_grupo_empresarial?: number
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "plano_contas_id_grupo_empresarial_fkey"
            columns: ["id_grupo_empresarial"]
            isOneToOne: false
            referencedRelation: "grupo_empresarial"
            referencedColumns: ["id"]
          },
        ]
      }
      plano_contas_itens: {
        Row: {
          conta: string
          desc_conta: string
          fl_ativa: boolean
          id: number
          id_class_bp_dre: number | null
          id_class_dfc: number | null
          id_class_imobilizado: number | null
          id_class_indicador: number | null
          id_class_nota_explicativa: number | null
          id_class_papel_trabalho: number | null
          id_class_subgrupo: number | null
          id_plano_contas: number
          natureza_imob: string | null
          reduzido: number
        }
        ComputedFields: never
        Insert: {
          conta: string
          desc_conta: string
          fl_ativa?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_class_dfc?: number | null
          id_class_imobilizado?: number | null
          id_class_indicador?: number | null
          id_class_nota_explicativa?: number | null
          id_class_papel_trabalho?: number | null
          id_class_subgrupo?: number | null
          id_plano_contas: number
          natureza_imob?: string | null
          reduzido: number
        }
        Update: {
          conta?: string
          desc_conta?: string
          fl_ativa?: boolean
          id?: number
          id_class_bp_dre?: number | null
          id_class_dfc?: number | null
          id_class_imobilizado?: number | null
          id_class_indicador?: number | null
          id_class_nota_explicativa?: number | null
          id_class_papel_trabalho?: number | null
          id_class_subgrupo?: number | null
          id_plano_contas?: number
          natureza_imob?: string | null
          reduzido?: number
        }
        Relationships: [
          {
            foreignKeyName: "plano_contas_itens_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "class_bp_dre"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_bp_dre_fkey"
            columns: ["id_class_bp_dre"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["bp_dre_id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_dfc_fkey"
            columns: ["id_class_dfc"]
            isOneToOne: false
            referencedRelation: "class_dfc"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_imobilizado_fkey"
            columns: ["id_class_imobilizado"]
            isOneToOne: false
            referencedRelation: "class_imobilizado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_indicador_fkey"
            columns: ["id_class_indicador"]
            isOneToOne: false
            referencedRelation: "class_indicador"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_ne_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "class_nota_explicativa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_ne_fkey"
            columns: ["id_class_nota_explicativa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["nota_explicativa_id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_papel_trabalho_fkey"
            columns: ["id_class_papel_trabalho"]
            isOneToOne: false
            referencedRelation: "class_papel_trabalho"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_papel_trabalho_fkey"
            columns: ["id_class_papel_trabalho"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["papel_trabalho_id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "class_subgrupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_id_class_subgrupo_fkey"
            columns: ["id_class_subgrupo"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["subgrupo_id"]
          },
          {
            foreignKeyName: "plano_contas_itens_plano_contas_id_fkey"
            columns: ["id_plano_contas"]
            isOneToOne: false
            referencedRelation: "plano_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_itens_plano_contas_id_fkey"
            columns: ["id_plano_contas"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["plano_contas_id"]
          },
        ]
      }
      plano_contas_vigencia: {
        Row: {
          ano_vigencia: number
          created_at: string | null
          empresa_id: number
          id: number
          plano_contas_id: number
        }
        ComputedFields: never
        Insert: {
          ano_vigencia: number
          created_at?: string | null
          empresa_id: number
          id?: number
          plano_contas_id: number
        }
        Update: {
          ano_vigencia?: number
          created_at?: string | null
          empresa_id?: number
          id?: number
          plano_contas_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "plano_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["plano_contas_id"]
          },
        ]
      }
      razao_importacao: {
        Row: {
          ano: number
          dt_importacao: string
          empresa_id: number
          fonte: string
          id: number
          mes: number
          nome_arquivo: string
          qtd_lancamentos: number
          total_credito: number
          total_debito: number
          user_importacao: string | null
        }
        ComputedFields: never
        Insert: {
          ano: number
          dt_importacao?: string
          empresa_id: number
          fonte: string
          id?: number
          mes: number
          nome_arquivo: string
          qtd_lancamentos?: number
          total_credito?: number
          total_debito?: number
          user_importacao?: string | null
        }
        Update: {
          ano?: number
          dt_importacao?: string
          empresa_id?: number
          fonte?: string
          id?: number
          mes?: number
          nome_arquivo?: string
          qtd_lancamentos?: number
          total_credito?: number
          total_debito?: number
          user_importacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "razao_importacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "razao_importacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "razao_importacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "razao_importacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      razao_lancamento: {
        Row: {
          ano: number
          conta: string
          contrapartida: string | null
          created_at: string | null
          credito: number
          data: string
          debito: number
          empresa_id: number
          fl_sem_caixa: boolean
          fl_tipo_manual: boolean
          historico: string
          id: number
          id_razao_importacao: number
          lote_origem: string | null
          mes: number
          tipo_imob: string | null
        }
        ComputedFields: never
        Insert: {
          ano: number
          conta: string
          contrapartida?: string | null
          created_at?: string | null
          credito?: number
          data: string
          debito?: number
          empresa_id: number
          fl_sem_caixa?: boolean
          fl_tipo_manual?: boolean
          historico?: string
          id?: number
          id_razao_importacao: number
          lote_origem?: string | null
          mes: number
          tipo_imob?: string | null
        }
        Update: {
          ano?: number
          conta?: string
          contrapartida?: string | null
          created_at?: string | null
          credito?: number
          data?: string
          debito?: number
          empresa_id?: number
          fl_sem_caixa?: boolean
          fl_tipo_manual?: boolean
          historico?: string
          id?: number
          id_razao_importacao?: number
          lote_origem?: string | null
          mes?: number
          tipo_imob?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "razao_lancamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "razao_lancamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "razao_lancamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "razao_lancamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "razao_lancamento_id_razao_importacao_fkey"
            columns: ["id_razao_importacao"]
            isOneToOne: false
            referencedRelation: "razao_importacao"
            referencedColumns: ["id"]
          },
        ]
      }
      user_grupo: {
        Row: {
          created_at: string | null
          id: number
          id_grupo_empresarial: number
          id_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          id_grupo_empresarial: number
          id_user: string
        }
        Update: {
          created_at?: string | null
          id?: number
          id_grupo_empresarial?: number
          id_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_grupo_id_grupo_empresarial_fkey"
            columns: ["id_grupo_empresarial"]
            isOneToOne: false
            referencedRelation: "grupo_empresarial"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_grupo_id_user_fkey"
            columns: ["id_user"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_perfil: {
        Row: {
          id: number
          id_empresa: number
          id_user: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          id_empresa: number
          id_user: string
        }
        Update: {
          id?: number
          id_empresa?: number
          id_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_perfil_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_perfil_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "user_perfil_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "user_perfil_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "user_perfil_id_user_fkey"
            columns: ["id_user"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          nome: string | null
          tp_perfil: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email?: string | null
          id: string
          nome?: string | null
          tp_perfil?: string
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          nome?: string | null
          tp_perfil?: string
        }
        Relationships: []
      }
    }
    Views: {
      vw_balancete_periodo: {
        Row: {
          ano: number | null
          ano_vigencia: number | null
          balancete_id: number | null
          conta: string | null
          descricao: string | null
          dt_importacao: string | null
          empresa_id: number | null
          mes: number | null
          reduzido: number | null
          saldo_anterior: number | null
          saldo_atual: number | null
          user_importacao: string | null
          val_credito: number | null
          val_debito: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_balancetes_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_empresas_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      vw_empresas_balancetes_vigencia: {
        Row: {
          ano: number | null
          ano_vigencia: number | null
          balancete_id: number | null
          dt_importacao: string | null
          empresa_id: number | null
          empresa_nome: string | null
          empresa_razao: string | null
          mes: number | null
          plano_contas_id: number | null
          user_importacao: string | null
          vigencia_id: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "plano_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["plano_contas_id"]
          },
        ]
      }
      vw_empresas_planocontas_vigencia: {
        Row: {
          ano_vigencia: number | null
          descricao: string | null
          empresa_id: number | null
          empresa_nome: string | null
          empresa_razao: string | null
          nome: string | null
          plano_contas_id: number | null
          vigencia_id: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "plano_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_contas_vigencia_plano_contas_id_fkey"
            columns: ["plano_contas_id"]
            isOneToOne: false
            referencedRelation: "vw_planocontas_vigencia"
            referencedColumns: ["plano_contas_id"]
          },
        ]
      }
      vw_planocontas_vigencia: {
        Row: {
          ano_vigencia: number | null
          bp_dre_id: number | null
          conta: string | null
          conta_ativa: boolean | null
          desc_bp_dre: string | null
          desc_conta: string | null
          desc_grupo: string | null
          desc_subgrupo: string | null
          empresa_abreviacao: string | null
          empresa_ativa: boolean | null
          empresa_cnpj: string | null
          empresa_id: number | null
          empresa_razao_social: string | null
          fl_consolida_ebisa: boolean | null
          fl_controlada: boolean | null
          fl_controladora: boolean | null
          grupo_id: number | null
          item_id: number | null
          nota_explicativa_desc: string | null
          nota_explicativa_id: number | null
          papel_trabalho_desc: string | null
          papel_trabalho_id: number | null
          papel_trabalho_sigla: string | null
          plano_contas_descricao: string | null
          plano_contas_id: number | null
          plano_contas_nome: string | null
          reduzido: number | null
          sigla_subgrupo: string | null
          subgrupo_id: number | null
          vigencia_id: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      definir_ferramentas_de_teste: {
        Args: { p_ligar: boolean }
        Returns: undefined
      }
      ferramentas_de_teste_ligadas: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      fn_dashboard_detalhe: {
        Args: {
          p_ano: number
          p_empresas: number[]
          p_id_class_bp_dre: number
          p_mes: number
        }
        Returns: {
          conta: string
          descricao: string
          reduzido: number
          saldo_anterior: number
          saldo_atual: number
          val_credito: number
          val_debito: number
        }[]
      }
      fn_dashboard_resumo: {
        Args: { p_ano: number; p_empresas: number[] }
        Returns: {
          id_class_bp_dre: number
          id_class_subgrupo: number
          mes: number
          saldo: number
          sigla_subgrupo: string
        }[]
      }
      fn_grupo_class_ne: { Args: { p_id: number }; Returns: number }
      fn_grupo_criar: {
        Args: { p_formatos?: string[]; p_nome: string; p_nome_logo?: string }
        Returns: number
      }
      fn_grupo_empresa: { Args: { p_id: number }; Returns: number }
      fn_grupo_nota: { Args: { p_id: number }; Returns: number }
      fn_grupo_nota_wrapper: { Args: { p_id: number }; Returns: number }
      fn_grupo_plano: { Args: { p_id: number }; Returns: number }
      fn_grupos_usuario: { Args: Record<PropertyKey, never>; Returns: number[] }
      fn_indicadores_conta: {
        Args: { p_ano: number; p_empresas: number[] }
        Returns: {
          mes: number
          saldo: number
          sigla_indicador: string
        }[]
      }
      fn_is_interno: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_is_super: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_nota_detalhe_salvar: {
        Args: {
          p_id_bp_dre: number
          p_id_class_ne: number
          p_id_nota: number
          p_id_subgrupo: number
          p_id_wrapper: number
          p_itens: Json
          p_titulo: string
        }
        Returns: number
      }
      fn_razao_importar: {
        Args: {
          p_ano: number
          p_arquivo: string
          p_empresa_id: number
          p_fonte: string
          p_itens: Json
          p_mes: number
          p_usuario: string
        }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
