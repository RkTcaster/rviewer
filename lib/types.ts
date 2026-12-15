// 1. Representa una fila de tu tabla principal 'draft'
export type Draft = {
  team: string;
  rival: string;
  team_1_select_1: string; // Ban 1
  team_2_select_1: string; // Ban 2
  team_1_select_2: string; // Pick 1
  team_2_select_2: string; // Pick 2
  team_1_select_3: string; // Ban 3
  team_2_select_3: string; // Ban 4
  decider: string;
  bo: number;
  reg_id: string;
  tour_id: string;
  event: string;
};

// 2. Para los resultados calculados de la tabla de mapas
export type MapStat = {
  mapName: string;
  picks: number;
  pick1: number;
  pick2: number;
  bans: number;
  ban1: number;
  ban2: number;
  deciders: number;
  rivalPicks: number;
  rivalBans: number;
  wins: number;
  played: number;
  attWins: number;
  attTotal: number;
  defWins: number;
  defTotal: number;
};

// 3. Para la tabla 'regions'
export type Region = {
  reg_id: string;
  region: string;
};

// 4. Para la tabla 'tournaments_played' o 'tournament'
export type Tournament = {
  tour_id: string;
  event: string;
  reg_id?: string;
};

// A `tournament` row with the hierarchy the main filter (Stats Rank v2) groups by:
// year → region → subregion → tournament. subregion only exists for qualifiers.
// reg_id is the made-up 'off_season' for stage 'off_season'; origin_reg_id is always the real one.
export type TournamentNode = {
  tour_id: string;
  event: string;
  reg_id: string;
  origin_reg_id: string;
  year: number | null;
  subregion: string | null;
  stage: string | null;
};

// Tournaments preselected when the URL has no `tour` param: every regional Stage 2 plus Champions.
// Read both by the server fetch (app/page.tsx) and by the Tournament filter and quick-tournament
// chips (components/Filters.tsx), so the two must stay in sync through this constant.
// An empty `tour=` param means "all tournaments" and overrides the defaults.
export const DEFAULT_TOURS = [
  'vct_2026_americas_stage_2',
  'vct_2026_emea_stage_2',
  'vct_2026_pacific_stage_2',
  'vct_2026_china_stage_2',
  'valorant_champions_2026',
];

// Equipos visibles por defecto en la tabla de Stats Rank y Neon + Phoenix
export const STATS_RANK_DEFAULT_TEAMS = [
  '100T', 'LOUD', 'G2', 'NRG', 'T1', 'JDG', 'FUT', 'GE', 'VIT', 'EDG', 'TYL', 'TL', 'PRX', 'KC', 'XLG', 'NS'
];

export type OverallMapStat = {
  mapName: string;
  picks: number;
  bans: number;
  deciders: number;
};

export type OverallMapFullStat = {
  mapName: string;
  picks: number;
  bans: number;
  deciders: number;
  attWins: number;
  attTotal: number;
  defWins: number;
  defTotal: number;
};

// Map Info on the new filter: `played` = maps played; picks / bans / deciders only count the
// `draftSeries` of the `series` selected that have a draft (qualifiers come without one)
export type MapInfoStat = OverallMapFullStat & { played: number };
export type MapInfoData = { stats: MapInfoStat[]; series: number; draftSeries: number };

export type TeamRankStats = {
  mapWins: number; mapPlayed: number;
  attWins: number; attTotal: number;
  defWins: number; defTotal: number;
  pistolWins: number; pistolTotal: number;
  antiEcoWins: number; antiEcoTotal: number;
  recoveryWins: number; recoveryTotal: number;
  pabWins: number; pabTotal: number;
  pabAtkWins: number; pabAtkTotal: number;
  pabDefWins: number; pabDefTotal: number;
  saves: number;       // lost rounds (time, spike or defuse) where the loser still had someone alive
  savesLost: number;   // lost rounds on maps with round_events data (saves' denominator)
  trades: number;      // the team's kills that traded a teammate's death (round_summary)
  tradeDeaths: number; // the team's deaths = rival kills, team kills left out (trades' denominator)
  fk: number;          // first kills of the round (round_events is_first_blood)
  trueFk: number;      // first kills the rival didn't trade within 5 s (is_traded false)
  fd: number;          // first deaths of the round (victim of the first blood)
  trueFd: number;      // first deaths the team didn't trade within 5 s
  trueFkWins: number;  // rounds with a true FK the team won (true FK into round win)
  trueFdWins: number;  // rounds with a true FD the team still won (true FD into round win)
  retakeDe: number;
  retakePl: number;
  postPlantPl: number;
  postPlantDe: number;
  first3Lost: number;
  first3Total: number;
  orbs: number;        // ultimate orbs the team took (team_orbs, GRID; only rounds GRID covers)
  orbCap: number;      // orbs there were in those rounds: 2 per round, 4 on Fracture
  orbFracture: number; // of those rounds, the ones on Fracture
};

// Maps Masters: por equipo y por mapa, victorias/jugados
export type MapWL = { wins: number; played: number; bans: number };
export type MapsMastersData = {
  stats: Record<string, Record<string, MapWL>>;
  maps: string[];
  /** Series selected, and how many of them have a draft (bans only count those) */
  series: number;
  draftSeries: number;
};

// Neon + Phoenix: per team and map — maps played, of those how many had the duo,
// and of the duo ones how many the team won. Its own type because MapWL only carries
// two counters and `bans` has no meaning here.
export type DuoMapStat = { played: number; duo: number; duoWins: number };
export type DuoStatsData = {
  stats: Record<string, Record<string, DuoMapStat>>;
  maps: string[];
};

export type CompositionStat = {
  map: string;
  composition: string;
  played: number;
  nonMirrorPlayed?: number;
  nonMirrorWins?: number;
  winRate?: number;
  teams?: { team: string; played: number }[];
  // Rondas del equipo que llevó la comp, por lado propio
  attWins?: number;
  attTotal?: number;
  defWins?: number;
  defTotal?: number;
};

export type MapCompositionStat = {
  map: string;
  composition: string;
  played: number;
  wins: number;
  attWins: number;
  attTotal: number;
  defWins: number;
  defTotal: number;
  players?: Record<string, string>; // agent → most-frequent player name for this comp
  lastPlayedUrl?: string;
  lastPlayedDate?: string;
};

export type AgentPickStat = {
  agent: string;
  map: string;
  timesPlayed: number;
  pickRate: number;
  totalMaps: number;
  comps: number;        // composiciones jugadas en ese mapa (denominador de pickRate)
  nonMirrorPlayed?: number;
  nonMirrorWins?: number;
};

export type AgentMatchDetail = {
  agent: string;        // agente jugado (para filtrar)
  map: string;
  team: string;         // equipo que jugó el agente
  opponent: string;
  won: boolean;
  roundsWon: number;    // rondas del mapa ganadas por team
  roundsPlayed: number; // rondas totales del mapa (0 si falta round_info)
  date: string;
  url?: string;         // source_url (vlr)
  composition: string[];   // agentes del equipo en ese mapa (ordenados)
  oppComposition: string[];// agentes del rival en ese mapa (ordenados)
};

// Una fila por equipo+mapa (incluye mirrors), con las rondas del lado propio del equipo
export type CompMatch = Omit<AgentMatchDetail, 'agent'> & {
  attWins: number;
  attTotal: number;
  defWins: number;
  defTotal: number;
};

export type PlayerStat = {
  player: string;
  agent: string;
  maps: number;
  kills: number;
  deaths: number;
  // K/D
  kd: number; kdAtk: number; kdDef: number;
  // Per-map averages
  rating: number; ratingAtk: number; ratingDef: number;
  acs: number; acsAtk: number; acsDef: number;
  avgKills: number; avgKillsAtk: number; avgKillsDef: number;
  avgDeaths: number; avgDeathsAtk: number; avgDeathsDef: number;
  assists: number; assistsAtk: number; assistsDef: number;
  adr: number; adrAtk: number; adrDef: number;
  hs: number; hsAtk: number; hsDef: number;
  fk: number; fkAtk: number; fkDef: number;
  fd: number; fdAtk: number; fdDef: number;
  fkfd: number; fkfdAtk: number; fkfdDef: number;
  kast: number; kastAtk: number; kastDef: number;
  entry: number; entryAtk: number; entryDef: number;
};

export type TournamentPlayerAvg = {
  kd: number; kdAtk: number; kdDef: number;
  rating: number; ratingAtk: number; ratingDef: number;
  acs: number; acsAtk: number; acsDef: number;
  adr: number; adrAtk: number; adrDef: number;
  hs: number;   hsAtk: number;   hsDef: number;
  fkfd: number; fkfdAtk: number; fkfdDef: number;
  kast: number; kastAtk: number; kastDef: number;
};

export type EconomyBin = { label: string; count: number; wins: number };

export type EconomyMatchup = { played: number; wins: number };
export type EconomyCategoryStats = {
  total:     EconomyMatchup;
  vsEco:     EconomyMatchup;
  vsSemiEco: EconomyMatchup;
  vsSemiBuy: EconomyMatchup;
  vsFullBuy: EconomyMatchup;
};
export type TeamEconomyCompare = {
  eco:     EconomyCategoryStats;
  semiEco: EconomyCategoryStats;
  semiBuy: EconomyCategoryStats;
  fullBuy: EconomyCategoryStats;
};

// Round after a lost pistol (R2 / R14), from the loser's side. eco rounds = losses - forced.
// postEco*: eco rounds whose following round (R3 / R15) has data, and how many of those were won.
export type PostPistolForceStat = { losses: number; forced: number; forcedWins: number; ecoWins: number; postEcoTotal: number; postEcoWins: number };
// *PostPlant: same counters, only for pistols lost by defuse (the loser attacked and planted)
export type TeamPostPistolForce = {
  r2: PostPistolForceStat; r14: PostPistolForceStat;
  r2PostPlant: PostPistolForceStat; r14PostPlant: PostPistolForceStat;
};

// Operator Use, per team and map, from round_buy + team_economy. eligible = rounds played minus
// 1, 2, 13 and 14 (pistols and their follow-ups; only 1 and 13 with the Outlaw); op = eligible rounds where at least one player
// held an Operator (bought that round or kept from the previous one).
export type OperatorUseSide = {
  eligible: number; op: number;
  kept: number;                            // Op rounds where a holder had it the previous round and survived, or died and the team won
  saved: number;                           // kept rounds whose previous round the team lost (the holder survived)
  opDecided: number; opWins: number;       // Op rounds with a known winner / won
  noOpDecided: number; noOpWins: number;   // same, for rounds without an Op
  fullEligible: number; fullOp: number;    // team loadout fullBuy (>= 20000)
  halfEligible: number; halfOp: number;    // team loadout semiBuy (15000-19999)
  opKills: number; opFk: number;           // kills / first kills made with the weapon (round_events, no team kills)
  fk: number;                              // first kills with any weapon, over every eligible round
  opFd: number;                            // first deaths of a player holding the weapon (per round_buy)
  fd: number;                              // first deaths with any weapon, over every eligible round
  agents: Record<string, number>;          // Op holders by agent
};
export type OperatorUseStat = { atk: OperatorUseSide; def: OperatorUseSide };
// Which weapon counts as "op": Operator only, Outlaw only, or either of the two
export type OperatorUseWeapon = 'op' | 'outlaw' | 'both';
export type OperatorUseWeaponData = {
  stats: Record<string, Record<string, OperatorUseStat>>;
  // team -> player -> map; for a player, op = eligible rounds where that player held the weapon
  players: Record<string, Record<string, Record<string, OperatorUseStat>>>;
};
// `series`: series of the filter; `buySeries`: the ones with round_buy rows (the data it needs)
export type OperatorUseData = {
  byWeapon: Record<OperatorUseWeapon, OperatorUseWeaponData>;
  maps: string[];
  series: number;
  buySeries: number;
};

// Time & Site, from round_summary. One entry per round and team, raw so the client can take
// medians over any set of maps. The plant is always the attacker's: on a team's def rounds it is
// the rival's plant against them. fbOwn = the team made the first kill (null without a first kill).
export type TimeSiteRound = { plantT: number | null; site: string | null; fbT: number | null; fbOwn: boolean | null };
// `series`: series of the filter; `dataSeries`: the ones with round_summary rows
export type TimeSiteData = {
  stats: Record<string, Record<string, { atk: TimeSiteRound[]; def: TimeSiteRound[] }>>; // team -> map -> side
  maps: string[];
  series: number;
  dataSeries: number;
};

// Team Profiling (radar): raw figure per axis; [n, d] pairs are rates. null = no data
export type TeamProfile = {
  atk: [number, number];     // ATK rounds won / played
  def: [number, number];     // DEF rounds won / played
  fk: [number, number];      // first duels won: FK / (FK + FD)
  plantMedian: number | null; // median plant second of the team's ATK rounds with a plant
  plants: number;
  meta: number | null;       // 0 = same agent picks as the teams shown, 1 = nothing in common
  metaMaps: number;          // maps the meta distance is averaged over
  orbs: [number, number];    // ultimate orbs taken / orbs there were (2 per round, 4 on Fracture)
  orbFracture: number;       // rounds with orb data on Fracture
  op: [number, number];      // eligible rounds with an Operator / eligible rounds (Operator Use)
};
// `series`: series of the filter; `buySeries` / `roundDataSeries`: the ones with round_buy /
// round_summary rows (Op use / FK and Atk speed)
export type TeamProfilingData = {
  teams: Record<string, TeamProfile>;
  series: number;
  buySeries: number;
  roundDataSeries: number;
};

// Weapon Pick, from round_buy + team_economy. A loadout is what the 5 players hold at the start of
// the round (bought, kept or dropped), weapons grouped by category plus armor, e.g. "4 Rifle + Op · 4 Heavy + Light".
// valued = rounds with a team_economy row; costSum / bankSum are the team's loadout value and bank
// left after buying, summed over those rounds. enemyCostSum is the rival's loadout value, summed
// over the enemyValued rounds.
export type WeaponPickLoadout = { rounds: number; decided: number; wins: number; valued: number; costSum: number; bankSum: number; enemyValued: number; enemyCostSum: number };
// Loadout value bins (same as Economy) and team bank bins; 'na' = no team_economy row
export type WeaponPickCost = 'eco' | 'semiEco' | 'semiBuy' | 'fullBuy' | 'na';
export type WeaponPickBank = 'b0' | 'b2' | 'b6' | 'b10' | 'na';
// Round groups: r1 = rounds 1 and 13, r3 = rounds 3 and 15, other = the rest
export type WeaponPickRound = 'r1' | 'r3' | 'other';
// Keyed by `${loadout}|${cost}|${bank}|${round}`
export type WeaponPickStat = { atk: Record<string, WeaponPickLoadout>; def: Record<string, WeaponPickLoadout> };
// `series`: series of the filter; `buySeries`: the ones with round_buy rows
export type WeaponPickData = {
  stats: Record<string, Record<string, WeaponPickStat>>; // team -> map -> side -> loadout key
  maps: string[];
  series: number;
  buySeries: number;
};

export type PlayerMatchPoint = {
  seriesId: string;
  date: string;
  rival: string;
  kd: number;     kdAtk: number;     kdDef: number;
  rating: number; ratingAtk: number; ratingDef: number;
  acs: number;    acsAtk: number;    acsDef: number;
  adr: number;    adrAtk: number;    adrDef: number;
  hs: number;     hsAtk: number;     hsDef: number;
  fkfd: number;   fkfdAtk: number;   fkfdDef: number;
  kast: number;   kastAtk: number;   kastDef: number;
  entry: number;  entryAtk: number;  entryDef: number;
  won: boolean;
};

export type PlayerTimeline = {
  player: string;
  agent: string;
  matches: PlayerMatchPoint[];
};

export type PlayerTimelineData = PlayerTimeline[];

export type TopPlayerPerformance = {
  player: string;
  team: string;
  acs: number;
  kills: number;
  deaths: number;
  assists: number;
  kd: number;
  kast: number;
  adr: number;
  hs: number;
  fk: number;
  fd: number;
  fkfd: number;
  map: string;
  event: string;
  date: string;
  sourceUrl: string;
};

export type LongestMapEntry = {
  map: string;
  duration: string;
  teamA: string;
  teamB: string;
  event: string;
  date: string;
  rounds: number;
  sourceUrl: string;
};

export type SkirmishPlayerStat = { name: string; wins: number; losses: number };

export type SkirmishTeamStat = {
  team: string;
  wins: number;
  losses: number;
  matchWins: number;
  bSideWins: number;
  players: SkirmishPlayerStat[];
};

export type SkirmishStats = {
  total: number;
  sideAWins: number;
  sideBWins: number;
  matchSideWinnerSum: number;
  teams: SkirmishTeamStat[];
};

export type SimulationRow = {
  week1_match_1: string;
  week1_match_2: string;
  week1_match_3: string;
  week2_match_1: string;
  week2_match_2: string;
  week2_match_3: string;
  pos1: string;
  pos2: string;
  pos3: string;
  pos4: string;
  pos5: string;
  pos6: string;
  group: string;
  region: string;
  tournament: string;
};

// Secuencia de veto de un equipo en una serie (Bo3: ban → pick → ban; Bo5: ban → pick)
export type VetoFlow = {
  ban1: string;
  pick: string;
  ban2: string | null; // solo Bo3; en Bo5 el select_3 es un pick y no se usa acá
  bo: number;
};

// Un mapa jugado por el equipo, en orden cronológico (para la timeline de forma)
export type FormMapPoint = {
  date: string;
  rival: string;
  event: string;
  map: string;
  roundsWon: number;
  roundsLost: number;
  won: boolean;
};

// Team → Maps on the new main filter: `series` the team played in the selection, `draftSeries`
// of them with a draft (picks / bans / deciders only count those), `lastMatchDate` its latest
// match in the selected tournaments
export type TeamMapsData = {
  mapStats: MapStat[];
  compositions: CompositionStat[];
  series: number;
  draftSeries: number;
  lastMatchDate: string | null;
};
// One side of Compare Maps on the new main filter (same counts as TeamMapsData)
export type TeamCompareData = {
  mapStats: MapStat[];
  draftOrder: { a: number; b: number };
  comps: MapCompositionStat[];
  series: number;
  draftSeries: number;
  lastMatchDate: string | null;
};
// One team's DashboardData on the new main filter (Compare Stats)
export type TeamDashboardData = Omit<DashboardData, 'lastMatchData'> & { series: number; draftSeries: number };
// A team of the Team select, by vlr id; `label` = tricode, plus the name when another option shares it
export type TeamOption = { id: string; tag: string; label: string; name: string | null };

export type DashboardData = {
  mapStats: MapStat[];
  draftOrder: {
    a: number;
    b: number;
  };
  pistols: { wins: number; total: number };
  antiEco: { wins: number; total: number };
  recovery: { wins: number; total: number };
  pab: { atkWins: number; defWins: number; wins: number; atkTotal:number; defTotal:number, total: number };
  lastMatchData: string | null;
  
};
// Series Outcomes (Bo3 only). Three independent blocks per team:
// veto order (team A opens the veto = draft.team), how the 2-x series were won,
// and overtime maps (a map went to OT when it played more than 24 rounds).
export type SeriesOutcomeStats = {
  series: number; wins: number;        // Bo3 series played / won
  asA: number; asAWins: number;        // as team A (draft.team)
  asB: number; asBWins: number;        // as team B (draft.rival)
  sweeps: number;                      // won 2-0
  down01: number; down01Wins: number;  // lost map 1 → of those, series won
  even11: number; even11Wins: number;  // won map 1 and lost map 2 → of those, series won
  ownPick: number; ownPickWins: number;     // own pick played / won (map 1 as A, map 2 as B)
  rivalPick: number; rivalPickWins: number; // rival's pick played / won
  decider: number; deciderWins: number;     // map 3 played / won
  maps: number; otMaps: number; otWins: number;
};

// Circuit-wide counters. Computed per series, not by summing teams (every series
// has two, that would double-count). sweeps + comebacks + closers === series.
export type SeriesOutcomeGlobal = {
  series: number; teamAWins: number;   // series won by the veto's team A
  sweeps: number;                      // 2-0
  comebacks: number;                   // 2-1 where the winner lost map 1
  closers: number;                     // 2-1 where the winner lost map 2
  maps: number; otMaps: number;
};

// `selected`: series of the filter; `withDraft`: the ones counted (only series with a draft are)
export type SeriesOutcomesData = {
  global: SeriesOutcomeGlobal;
  teams: Record<string, SeriesOutcomeStats>;
  selected: number;
  withDraft: number;
};
