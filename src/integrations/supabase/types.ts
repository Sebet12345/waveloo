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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      bans: {
        Row: {
          banned_by: string | null
          created_at: string
          reason: string | null
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          banned_by?: string | null
          created_at?: string
          reason?: string | null
          space_id: string
          user_id: string
        }
        Update: {
          banned_by?: string | null
          created_at?: string
          reason?: string | null
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bans_banned_by_fkey"
            columns: ["banned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bans_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked: string
          blocker: string
        }
        ComputedFields: never
        Insert: {
          blocked: string
          blocker?: string
        }
        Update: {
          blocked?: string
          blocker?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_fkey"
            columns: ["blocked"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_fkey"
            columns: ["blocker"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          answered_at: string | null
          callee_id: string
          caller_id: string
          conversation_id: string
          created_at: string
          ended_at: string | null
          id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          callee_id: string
          caller_id?: string
          conversation_id: string
          created_at?: string
          ended_at?: string | null
          id?: string
          status?: string
        }
        Update: {
          answered_at?: string | null
          callee_id?: string
          caller_id?: string
          conversation_id?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_callee_id_fkey"
            columns: ["callee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          category: string | null
          created_at: string
          id: string
          kind: string
          name: string
          position: number
          space_id: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          kind?: string
          name: string
          position?: number
          space_id: string
          topic?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          position?: number
          space_id?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channels_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          id: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          user_a: string
          user_b: string
        }
        Update: {
          id?: string
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          created_at: string
          requested_by: string
          status: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          requested_by: string
          status?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          requested_by?: string
          status?: string
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          kind: string
          player_a: string
          player_b: string
          state: NonNullable<Json>
          status: string
          turn: string
          updated_at: string
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          kind: string
          player_a?: string
          player_b: string
          state: NonNullable<Json>
          status?: string
          turn: string
          updated_at?: string
          winner?: string | null
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          kind?: string
          player_a?: string
          player_b?: string
          state?: NonNullable<Json>
          status?: string
          turn?: string
          updated_at?: string
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_player_a_fkey"
            columns: ["player_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_player_b_fkey"
            columns: ["player_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_call_members: {
        Row: {
          alive_at: string
          call_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alive_at?: string
          call_id: string
          user_id: string
        }
        Update: {
          alive_at?: string
          call_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_call_members_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "group_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_call_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_calls: {
        Row: {
          alive_at: string
          created_at: string
          ended_at: string | null
          group_id: string
          id: string
          started_by: string
        }
        ComputedFields: never
        Insert: {
          alive_at?: string
          created_at?: string
          ended_at?: string | null
          group_id: string
          id?: string
          started_by: string
        }
        Update: {
          alive_at?: string
          created_at?: string
          ended_at?: string | null
          group_id?: string
          id?: string
          started_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_calls_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_calls_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          max_uses: number | null
          space_id: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          max_uses?: number | null
          space_id: string
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          max_uses?: number | null
          space_id?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      member_roles: {
        Row: {
          role_id: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role_id: string
          space_id: string
          user_id: string
        }
        Update: {
          role_id?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_roles_space_id_user_id_fkey"
            columns: ["space_id", "user_id"]
            isOneToOne: false
            referencedRelation: "space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          emoji: string
          message_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          emoji: string
          message_id: number
          user_id?: string
        }
        Update: {
          emoji?: string
          message_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          channel_id: string | null
          conversation_id: string | null
          created_at: string
          edited_at: string | null
          group_id: string | null
          id: number
          reply_to: number | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body: string
          channel_id?: string | null
          conversation_id?: string | null
          created_at?: string
          edited_at?: string | null
          group_id?: string | null
          id?: never
          reply_to?: number | null
          sender_id?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          channel_id?: string | null
          conversation_id?: string | null
          created_at?: string
          edited_at?: string | null
          group_id?: string | null
          id?: never
          reply_to?: number | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_fkey"
            columns: ["reply_to"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_overrides: {
        Row: {
          created_at: string
          user_id: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          viewer_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_overrides_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          alt_avatar_path: string | null
          alt_banner_color: string | null
          alt_banner_path: string | null
          alt_bio: string | null
          alt_display_name: string | null
          alt_pronouns: string | null
          avatar_frame: string
          avatar_path: string | null
          badges: string[]
          banner_color: string | null
          banner_color2: string | null
          banner_fx: string
          banner_path: string | null
          bio: string | null
          card_style: string
          custom_status: string | null
          display_name: string
          frame_color: string | null
          id: string
          name_color: string | null
          name_color2: string | null
          name_effect: string
          name_font: string
          pronouns: string | null
          theme: Json | null
          username: string
          username_changed_at: string | null
        }
        ComputedFields: never
        Insert: {
          alt_avatar_path?: string | null
          alt_banner_color?: string | null
          alt_banner_path?: string | null
          alt_bio?: string | null
          alt_display_name?: string | null
          alt_pronouns?: string | null
          avatar_frame?: string
          avatar_path?: string | null
          badges?: string[]
          banner_color?: string | null
          banner_color2?: string | null
          banner_fx?: string
          banner_path?: string | null
          bio?: string | null
          card_style?: string
          custom_status?: string | null
          display_name: string
          frame_color?: string | null
          id: string
          name_color?: string | null
          name_color2?: string | null
          name_effect?: string
          name_font?: string
          pronouns?: string | null
          theme?: Json | null
          username: string
          username_changed_at?: string | null
        }
        Update: {
          alt_avatar_path?: string | null
          alt_banner_color?: string | null
          alt_banner_path?: string | null
          alt_bio?: string | null
          alt_display_name?: string | null
          alt_pronouns?: string | null
          avatar_frame?: string
          avatar_path?: string | null
          badges?: string[]
          banner_color?: string | null
          banner_color2?: string | null
          banner_fx?: string
          banner_path?: string | null
          bio?: string | null
          card_style?: string
          custom_status?: string | null
          display_name?: string
          frame_color?: string | null
          id?: string
          name_color?: string | null
          name_color2?: string | null
          name_effect?: string
          name_font?: string
          pronouns?: string | null
          theme?: Json | null
          username?: string
          username_changed_at?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          created_at: string | null
          endpoint: string
          id: string
          keys: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          endpoint: string
          id?: string
          keys: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string | null
          endpoint?: string
          id?: string
          keys?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          color: string
          id: string
          name: string
          permissions: string[]
          position: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          id?: string
          name: string
          permissions?: string[]
          position?: number
          space_id: string
        }
        Update: {
          color?: string
          id?: string
          name?: string
          permissions?: string[]
          position?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_members: {
        Row: {
          joined_at: string
          nickname: string | null
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          nickname?: string | null
          space_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          nickname?: string | null
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_members_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          accent: string | null
          created_at: string
          default_permissions: string[]
          description: string | null
          icon_path: string | null
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          accent?: string | null
          created_at?: string
          default_permissions?: string[]
          description?: string | null
          icon_path?: string | null
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          accent?: string | null
          created_at?: string
          default_permissions?: string[]
          description?: string | null
          icon_path?: string | null
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "spaces_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_group_member: {
        Args: { gid: string; uid: string }
        Returns: undefined
      }
      blocked_between: { Args: { a: string; b: string }; Returns: boolean }
      can_attach_scope: { Args: { scope: string }; Returns: boolean }
      can_join_group_audio: { Args: { topic: string }; Returns: boolean }
      can_manage_space_icon: { Args: { scope: string }; Returns: boolean }
      can_read_scope: { Args: { scope: string }; Returns: boolean }
      create_group: {
        Args: { group_name: string; member_ids: string[] }
        Returns: string
      }
      create_space: { Args: { space_name: string }; Returns: string }
      end_group_call: { Args: { cid: string }; Returns: undefined }
      find_user_id: { Args: { name: string }; Returns: string }
      friend_request: { Args: { other: string }; Returns: string }
      has_perm: { Args: { perm: string; sid: string }; Returns: boolean }
      is_friend: { Args: { a: string; b: string }; Returns: boolean }
      is_member: { Args: { sid: string }; Returns: boolean }
      join_group_call: { Args: { cid: string }; Returns: undefined }
      join_space: { Args: { invite_code: string }; Returns: string }
      kick_member: {
        Args: { do_ban?: boolean; sid: string; uid: string; why?: string }
        Returns: undefined
      }
      leave_group: { Args: { gid: string }; Returns: undefined }
      leave_group_call: { Args: { cid: string }; Returns: undefined }
      leave_space: { Args: { sid: string }; Returns: undefined }
      open_dm: { Args: { other: string }; Returns: string }
      ping_group_call: { Args: { cid: string }; Returns: undefined }
      remove_friend: { Args: { other: string }; Returns: undefined }
      remove_group_member: {
        Args: { gid: string; uid: string }
        Returns: undefined
      }
      set_member_role: {
        Args: { on_off: boolean; rid: string; sid: string; uid: string }
        Returns: undefined
      }
      start_group_call: {
        Args: { gid: string }
        Returns: {
          alive_at: string
          created_at: string
          ended_at: string | null
          group_id: string
          id: string
          started_by: string
        }
        SetofOptions: {
          from: "*"
          to: "group_calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      top_position: { Args: { sid: string; uid: string }; Returns: number }
      unban_member: { Args: { sid: string; uid: string }; Returns: undefined }
      user_group_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      username_available: { Args: { name: string }; Returns: boolean }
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
