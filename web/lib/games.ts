import type { GameId } from "./engine";

export const GAME_INFO: Record<GameId, { name: string; icon: string; blurb: string }> = {
  duel: { name: "This or That", icon: "⚔️", blurb: "Two enter, you pick one" },
  tug: { name: "Tug of War", icon: "🪢", blurb: "Pull the rope to show how much" },
  best: { name: "Love & Lose", icon: "💘", blurb: "Best and worst out of four" },
  slot: { name: "Squeeze In", icon: "🪜", blurb: "Fit one between three others" },
  tier: { name: "Tier Drop", icon: "💧", blurb: "Straight into S, A, B, C or D" },
  king: { name: "King of the Hill", icon: "👑", blurb: "Can anyone take the crown?" },
  blitz: { name: "Blitz", icon: "⚡", blurb: "Three seconds, go with your gut" },
  blind: { name: "Blind Rank", icon: "🔮", blurb: "Rank five without seeing what's next" },
};
