import fs from 'fs';
import path from 'path';

export interface UserRecord {
  user_id: number;
  username: string;
  password_hash: string;
  nickname: string;
  created_at: number;
}

export interface RoomRecord {
  room_id: number;
  room_code: string;
  host_player_id: string;
  selected_city: number;
  room_status: 'waiting' | 'playing' | 'closed';
  current_player_count: number;
  max_players: number;
  idle_warned: number;
  insufficient_deadline: number | null;
  created_at: number;
  last_active_at: number;
}

export interface RoomPlayerRecord {
  id: number;
  room_id: number;
  player_id: string;
  player_name: string;
  selected_character: number | null;
  is_ready: number;
  is_online: number;
  is_host: number;
  joined_at: number;
}

export interface GameConfig {
  configurable_rules: {
    min_players: number;
    max_players: number;
    max_rounds: number;
    turn_seconds: number;
    answer_seconds: number;
    duel_seconds: number;
    room_idle_warn_seconds: number;
    room_idle_dissolve_seconds: number;
    insufficient_player_countdown_seconds: number;
    offline_quit_seconds: number;
    rematch_invite_seconds: number;
    abilities_enabled: boolean;
    [key: string]: unknown;
  };
  economy: {
    initial_coins: number;
    start_pass_bonus: number;
    correct_answer_discount: number;
    upgrade_cost_ratio: Record<string, number>;
    sell_refund_ratio: number;
    fixed_toll_amount: Record<string, number>;
    scoring: {
      territory_points: Record<string, number>;
      coin_bonus_divisor: number;
      coin_bonus_cap: number;
    };
  };
  characters: Array<{
    id: number;
    name: string;
    emoji: string;
    color: string;
    tag: string;
    desc: string;
    ability: {
      category: string;
      trigger: string;
      max_uses: number | null;
      effect_key: string;
      [key: string]: unknown;
    };
  }>;
  cities: Array<{
    id: number;
    name: string;
    theme: string;
    desc: string;
    base_price: number;
    toll_mul: number;
    event_cost: number;
    event_reward: number;
    tiles: Array<{
      idx: number;
      type: 'start' | 'property' | 'event' | 'chance';
      t: 's' | 'c' | 'e' | 'f';
      name: string;
      tier: number;
      property_price: number;
      intro: string;
    }>;
  }>;
}

export const SECRET_KEY = process.env.QUIZGO_SECRET_KEY || 'quizgo-city-quest-dev-secret';

export function loadGameConfig(): GameConfig {
  const cfgPath = path.join(process.cwd(), 'game_config.json');
  return JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as GameConfig;
}
