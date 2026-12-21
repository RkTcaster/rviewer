// lib/data/rankings.ts — stats por torneo: ranking de equipos, maps masters, timeline de forma
import { supabase } from '../supabase';
import { versioned, fetchAllPages, fetchAllBySeries, getAllSeriesIds, getTeamSeriesIds, getReducedTourList } from './helpers';
import { FormMapPoint, MapsMastersData, MapWL, TeamRankStats } from '../types';
import { DraftRow, PlayerPerformanceRow, RoundInfoRow } from './rows';
import { getTeamKeys, keyOf } from './teamKeys';

// v2: saves / savesLost from round_events
// v3: trades / tradeDeaths from round_summary
// v4: fk / trueFk from round_events
// v5: fd / trueFd from round_events
// v6: trueFkWins / trueFdWins (rounds won after a true FK / FD)
// v7: series-wide queries in chunks (v6 could cache a result cut by a statement timeout)
// v8: chunks retry and throw instead of returning cut rows (v7 could still cache them)
// v9 / v10: pages of 10000 rows, retries with backoff (same figures; new keys to time uncached loads)
// v11: getAllSeriesIds strict (v10 could cache an empty result after a timeout)
// v12: teams by vlr id, keyed by getTeamKeys (a team that changed tag is one row)
// v13: orbs / orbCap / orbFracture from team_orbs
export const getTournamentRankings = versioned('tournament-rankings-v13', getTournamentRankings_impl);
async function getTournamentRankings_impl(filters: RankingFilters): Promise<Record<string, TeamRankStats>> {
  const rows = await loadRankingRows(filters);
  return rows ? aggregateRankings(rows) : {};
}

// Stats Rank map filter: the same stats per map (round_info.map), then per team. Every stat is a
// counter, so the page sums the selected maps.
// v2: orbs / orbCap / orbFracture from team_orbs
export const getTournamentRankingsByMap = versioned('tournament-rankings-by-map-v2', getTournamentRankingsByMap_impl);
async function getTournamentRankingsByMap_impl(filters: RankingFilters): Promise<Record<string, Record<string, TeamRankStats>>> {
  const rows = await loadRankingRows(filters);
  if (!rows) return {};
  const mapOf = new Map<string, string>();
  for (const r of rows.rounds) if (r.map_id && r.map) mapOf.set(r.map_id, r.map.trim());
  const groups: Record<string, Omit<RankingRows, 'keys'>> = {};
  const group = (mapId: string) => {
    const map = mapOf.get(mapId);
    return map ? (groups[map] ??= { rounds: [], killRows: [], summaryRows: [], perfRows: [], orbRows: [] }) : null;
  };
  for (const r of rows.rounds) group(r.map_id)?.rounds.push(r);
  for (const k of rows.killRows) group(k.map_id)?.killRows.push(k);
  for (const s of rows.summaryRows) group(s.map_id)?.summaryRows.push(s);
  for (const p of rows.perfRows) group(p.map_id)?.perfRows.push(p);
  for (const o of rows.orbRows) group(o.map_id)?.orbRows.push(o);
  return Object.fromEntries(Object.entries(groups).map(([map, g]) => [map, aggregateRankings({ ...g, keys: rows.keys })]));
}

// allSeries (Stats Rank v2): series from round_info, drafts or not; reg and last are ignored.
// teams (with allSeries): only series those teams played, see getAllSeriesIds
// teamId (with allSeries, Compare Stats): only the series of that team (vlr id), cut to its
// last N with `last`; the result is keyed like every team (getTeamKeys), the caller reads the team's own
type RankingFilters = { tour?: string; reg?: string[]; bo?: string; last?: string; dateFrom?: string; dateTo?: string; allSeries?: boolean; teams?: string[]; teamId?: string };
type KillRow = {
  map_id: string; round: number; team_id_vlr: string | null; victim_id: string | null; victim_team_id_vlr: string | null;
  is_first_blood: boolean | null; is_traded: boolean | null;
};
type SummaryRow = { map_id: string; team_a_id_vlr: string; team_b_id_vlr: string; kills_team_a: number; kills_team_b: number; trades_team_a: number; trades_team_b: number };
type PerfRow = Pick<PlayerPerformanceRow, 'map_id' | 'team_id_vlr' | 'DE' | 'PL'>;
type OrbRow = { map_id: string; map: string; team_id_vlr: string; orbs: number };
// round_info columns the rankings read (map for the by-map grouping)
type RankRound = Pick<RoundInfoRow, 'map_id' | 'map' | 'round' | 'side' | 'winCon' | 'rndA' | 'team_a_id_vlr' | 'team_b_id_vlr'>;
type RankingRows = {
  rounds: RankRound[]; killRows: KillRow[]; summaryRows: SummaryRow[]; perfRows: PerfRow[]; orbRows: OrbRow[];
  keys: Awaited<ReturnType<typeof getTeamKeys>>;
};

// The rows behind the rankings, read one table after the other (in parallel they hit the
// statement timeout on a cold read). null when the selection has no rounds.
async function loadRankingRows(filters: RankingFilters): Promise<RankingRows | null> {
  let seriesIds: (string | number)[];
  if (filters.allSeries) {
    seriesIds = filters.teamId
      ? (await getTeamSeriesIds({ ...filters, teamId: filters.teamId })).seriesIds
      : await getAllSeriesIds(filters);
  } else {
    let idQuery = supabase.from('draft').select('series_id').not('tour_id', 'in', await getReducedTourList());
    if (filters.tour) idQuery = idQuery.in('tour_id', filters.tour.split(','));
    if (filters.reg && filters.reg.length > 0) idQuery = idQuery.in('reg_id', filters.reg);
    if (filters.bo && filters.bo !== 'all') idQuery = idQuery.eq('bo', parseInt(filters.bo));
    if (filters.dateFrom) idQuery = idQuery.gte('date', filters.dateFrom);
    if (filters.dateTo)   idQuery = idQuery.lte('date', filters.dateTo);
    if (filters.last && filters.last !== 'all') idQuery = idQuery.order('date', { ascending: false }).limit(parseInt(filters.last));

    const { data: idList } = await idQuery;
    seriesIds = [...new Set((idList ?? []).map(x => x.series_id))];
  }
  if (seriesIds.length === 0) return null;
  const keys = await getTeamKeys();
  const rounds = await fetchAllBySeries<RankRound>(seriesIds, (ids, from, to) =>
    supabase.from('round_info').select('map_id, map, round, side, winCon, rndA, team_a_id_vlr, team_b_id_vlr').in('series_id', ids).range(from, to)
  );
  if (!rounds || rounds.length === 0) return null;

  // Kills: deaths per round (saves) and first bloods (FK / FD)
  const killRows = await fetchAllBySeries<KillRow>(seriesIds, (ids, from, to) =>
    supabase.from('round_events')
      .select('map_id, round, team_id_vlr, victim_id, victim_team_id_vlr, is_first_blood, is_traded')
      .in('series_id', ids)
      .eq('type', 'kill')
      .order('series_id')
      .order('team_map_round_id')
      .order('ev_index')
      .range(from, to)
  );
  // Trades
  const summaryRows = await fetchAllBySeries<SummaryRow>(seriesIds, (ids, from, to) =>
    supabase.from('round_summary')
      .select('map_id, team_a_id_vlr, team_b_id_vlr, kills_team_a, kills_team_b, trades_team_a, trades_team_b')
      .in('series_id', ids)
      .order('series_id')
      .order('team_map_round_id')
      .range(from, to)
  );
  // Retake efficiency / post plant
  const perfRows = await fetchAllBySeries<PerfRow>(seriesIds, (ids, from, to) =>
    supabase.from('player_performance')
      .select('map_id, team_id_vlr, DE, PL')
      .in('series_id', ids)
      .range(from, to)
  );
  // Ultimate orbs (GRID, see handoff/terminada/RKTDATA_TEAM_ORBS.md): one row per team and round, only
  // for the rounds GRID covers; a round without rows has no data, not 0 orbs
  const orbRows = await fetchAllBySeries<OrbRow>(seriesIds, (ids, from, to) =>
    supabase.from('team_orbs')
      .select('map_id, map, team_id_vlr, orbs')
      .in('series_id', ids)
      .order('series_id')
      .order('team_map_round_id')
      .order('team_id_vlr')
      .range(from, to)
  );
  return { rounds, killRows, summaryRows, perfRows, orbRows, keys };
}

function aggregateRankings({ rounds, killRows, summaryRows, perfRows, orbRows, keys }: RankingRows): Record<string, TeamRankStats> {
  // Deaths per round and team from round_events, to know who survived a lost round. Distinct
  // victims, since a revived player can die twice. Only maps with kill rows have data.
  const mapsWithEvents = new Set(killRows.map(k => k.map_id));
  const deadBy: Record<string, Set<string>> = {};
  for (const k of killRows) {
    if (!k.victim_id) continue;
    (deadBy[`${k.map_id}|${Number(k.round)}|${keyOf(keys, k.victim_team_id_vlr)}`] ??= new Set()).add(k.victim_id);
  }
  // Round endings where the loser can still have players alive
  const SAVE_WIN_CONS = new Set(['tim', 'boom', 'defus']);

  const teamStats: Record<string, TeamRankStats> = {};
  const mapLastRound: Record<string, RankRound> = {};
  const roundWinner: Record<string, string> = {};

  // Per-map key rounds for antiEco/recovery/PAB calculation
  type MapKeyRounds = {
    teamA: string; teamB: string;
    r1?: boolean; r2?: boolean; r3?: boolean; r3side?: string;
    r13?: boolean; r14?: boolean; r15?: boolean; r15side?: string;
  };
  const mapKeyRounds: Record<string, MapKeyRounds> = {};

  const init = (team: string) => {
    if (!teamStats[team]) teamStats[team] = {
      mapWins: 0, mapPlayed: 0,
      attWins: 0, attTotal: 0,
      defWins: 0, defTotal: 0,
      pistolWins: 0, pistolTotal: 0,
      antiEcoWins: 0, antiEcoTotal: 0,
      recoveryWins: 0, recoveryTotal: 0,
      pabWins: 0, pabTotal: 0,
      pabAtkWins: 0, pabAtkTotal: 0,
      pabDefWins: 0, pabDefTotal: 0,
      saves: 0, savesLost: 0,
      trades: 0, tradeDeaths: 0,
      fk: 0, trueFk: 0,
      fd: 0, trueFd: 0,
      trueFkWins: 0, trueFdWins: 0,
      retakeDe: 0,
      retakePl: 0,
      postPlantPl: 0,
      postPlantDe: 0,
      first3Lost: 0,
      first3Total: 0,
      orbs: 0, orbCap: 0, orbFracture: 0,
    };
  };

  // Single pass: atk/def, pistols, key rounds
  rounds.forEach((r) => {
    const id = r.map_id;
    if (!id) return;
    const tA = keyOf(keys, r.team_a_id_vlr);
    const tB = keyOf(keys, r.team_b_id_vlr);
    if (!tA || !tB) return;
    init(tA); init(tB);

    const roundNum = Number(r.round);
    const wonA = Number(r.rndA) === 1;
    roundWinner[`${id}|${roundNum}`] = wonA ? tA : tB;
    const rawSide = r.side?.trim().toLowerCase();
    const sideB = rawSide === 'atk' ? 'def' : 'atk';

    if (!mapLastRound[id] || roundNum > Number(mapLastRound[id].round)) mapLastRound[id] = r;
    if (!mapKeyRounds[id]) mapKeyRounds[id] = { teamA: tA, teamB: tB };

    // Atk/Def rounds
    if (rawSide === 'atk') { teamStats[tA].attTotal++; if (wonA) teamStats[tA].attWins++; }
    else if (rawSide === 'def') { teamStats[tA].defTotal++; if (wonA) teamStats[tA].defWins++; }
    if (sideB === 'atk') { teamStats[tB].attTotal++; if (!wonA) teamStats[tB].attWins++; }
    else if (sideB === 'def') { teamStats[tB].defTotal++; if (!wonA) teamStats[tB].defWins++; }

    // Saves: the loser kept players alive and let the round go (time, spike or defuse)
    if (mapsWithEvents.has(id)) {
      const loser = wonA ? tB : tA;
      teamStats[loser].savesLost++;
      const dead = deadBy[`${id}|${roundNum}|${loser}`]?.size ?? 0;
      if (SAVE_WIN_CONS.has(r.winCon?.trim().toLowerCase() ?? '') && dead < 5) teamStats[loser].saves++;
    }

    // Pistols
    if (roundNum === 1 || roundNum === 13) {
      teamStats[tA].pistolTotal++;
      teamStats[tB].pistolTotal++;
      if (wonA) teamStats[tA].pistolWins++;
      else teamStats[tB].pistolWins++;
    }

    // Store key rounds for 2nd pass
    const kr = mapKeyRounds[id];
    if (roundNum === 1)  { kr.r1 = wonA; }
    if (roundNum === 2)  { kr.r2 = wonA; }
    if (roundNum === 3)  { kr.r3 = wonA; kr.r3side = rawSide; }
    if (roundNum === 13) { kr.r13 = wonA; }
    if (roundNum === 14) { kr.r14 = wonA; }
    if (roundNum === 15) { kr.r15 = wonA; kr.r15side = rawSide; }
  });

  // Map winners
  Object.values(mapLastRound).forEach((finalRound) => {
    const tA = keyOf(keys, finalRound.team_a_id_vlr);
    const tB = keyOf(keys, finalRound.team_b_id_vlr);
    if (!tA || !tB) return;
    init(tA); init(tB);
    teamStats[tA].mapPlayed++;
    teamStats[tB].mapPlayed++;
    if (Number(finalRound.rndA) === 1) teamStats[tA].mapWins++;
    else teamStats[tB].mapWins++;
  });

  // Second pass: antiEco / recovery / PAB per half
  function processHalf(
    tA: string, tB: string,
    pistolA: boolean | undefined,
    r2A: boolean | undefined,
    r3A: boolean | undefined,
    r3SideA: string | undefined
  ) {
    if (pistolA === undefined) return;

    if (r2A !== undefined) {
      const r2B = !r2A;
      // TeamA
      if (pistolA) { teamStats[tA].antiEcoTotal++; if (r2A) teamStats[tA].antiEcoWins++; }
      else         { teamStats[tA].recoveryTotal++; if (r2A) teamStats[tA].recoveryWins++; }
      // TeamB
      if (!pistolA) { teamStats[tB].antiEcoTotal++; if (r2B) teamStats[tB].antiEcoWins++; }
      else          { teamStats[tB].recoveryTotal++; if (r2B) teamStats[tB].recoveryWins++; }
    }

    if (r2A !== undefined && r3A !== undefined) {
      const r3B = !r3A;
      const r3SideB = r3SideA === 'atk' ? 'def' : r3SideA === 'def' ? 'atk' : undefined;
      // PAB teamA: won pistol AND anti-eco
      if (pistolA && r2A) {
        teamStats[tA].pabTotal++; if (r3A) teamStats[tA].pabWins++;
        if (r3SideA === 'atk') { teamStats[tA].pabAtkTotal++; if (r3A) teamStats[tA].pabAtkWins++; }
        else if (r3SideA === 'def') { teamStats[tA].pabDefTotal++; if (r3A) teamStats[tA].pabDefWins++; }
      }
      // PAB teamB: teamB won pistol (!pistolA) AND anti-eco (!r2A)
      if (!pistolA && !r2A) {
        teamStats[tB].pabTotal++; if (r3B) teamStats[tB].pabWins++;
        if (r3SideB === 'atk') { teamStats[tB].pabAtkTotal++; if (r3B) teamStats[tB].pabAtkWins++; }
        else if (r3SideB === 'def') { teamStats[tB].pabDefTotal++; if (r3B) teamStats[tB].pabDefWins++; }
      }
    }
  }

  Object.values(mapKeyRounds).forEach(({ teamA, teamB, r1, r2, r3, r3side, r13, r14, r15, r15side }) => {
    processHalf(teamA, teamB, r1, r2, r3, r3side);
    processHalf(teamA, teamB, r13, r14, r15, r15side);
  });

  // First-3-lost: among halves where a team lost the pistol AND R2, count how
  // many also lost R3 (full L-L-L sweep). Denominator = pistol+R2 losses.
  Object.values(mapKeyRounds).forEach(({ teamA, teamB, r1, r2, r3, r13, r14, r15 }) => {
    if (r1 !== undefined && r2 !== undefined && r3 !== undefined) {
      // teamA lost pistol (!r1) and R2 (!r2)
      if (!r1 && !r2) { teamStats[teamA].first3Total++; if (!r3) teamStats[teamA].first3Lost++; }
      // teamB lost pistol (r1) and R2 (r2)
      if (r1 && r2)   { teamStats[teamB].first3Total++; if (r3)  teamStats[teamB].first3Lost++; }
    }
    if (r13 !== undefined && r14 !== undefined && r15 !== undefined) {
      if (!r13 && !r14) { teamStats[teamA].first3Total++; if (!r15) teamStats[teamA].first3Lost++; }
      if (r13 && r14)   { teamStats[teamB].first3Total++; if (r15)  teamStats[teamB].first3Lost++; }
    }
  });

  // True first kills / deaths: first bloods the victim's team didn't trade. is_traded uses a 5 s
  // window (matches a manual check on every Champions 2026 kill). First bloods are never team kills.
  // One first blood per round, so the wins count rounds won after a true FK / FD.
  for (const k of killRows) {
    if (!k.is_first_blood) continue;
    const team = keyOf(keys, k.team_id_vlr);
    const victimTeam = keyOf(keys, k.victim_team_id_vlr);
    const winner = roundWinner[`${k.map_id}|${Number(k.round)}`];
    if (team) {
      init(team);
      teamStats[team].fk++;
      if (!k.is_traded) {
        teamStats[team].trueFk++;
        if (winner === team) teamStats[team].trueFkWins++;
      }
    }
    if (victimTeam) {
      init(victimTeam);
      teamStats[victimTeam].fd++;
      if (!k.is_traded) {
        teamStats[victimTeam].trueFd++;
        if (winner === victimTeam) teamStats[victimTeam].trueFdWins++;
      }
    }
  }

  // Trades: round_summary kills already leave team kills out, and one team's kills are the other's deaths
  for (const r of summaryRows) {
    const tA = keyOf(keys, r.team_a_id_vlr);
    const tB = keyOf(keys, r.team_b_id_vlr);
    if (!tA || !tB) continue;
    init(tA); init(tB);
    teamStats[tA].trades += Number(r.trades_team_a) || 0;
    teamStats[tA].tradeDeaths += Number(r.kills_team_b) || 0;
    teamStats[tB].trades += Number(r.trades_team_b) || 0;
    teamStats[tB].tradeDeaths += Number(r.kills_team_a) || 0;
  }

  // Retake efficiency from player_performance
  const perfByMapTeam: Record<string, { de: number; pl: number }> = {};
  for (const p of perfRows) {
    const k = `${p.map_id}__${keyOf(keys, p.team_id_vlr)}`;
    if (!perfByMapTeam[k]) perfByMapTeam[k] = { de: 0, pl: 0 };
    perfByMapTeam[k].de += Number(p.DE) || 0;
    perfByMapTeam[k].pl += Number(p.PL) || 0;
  }

  Object.entries(mapLastRound).forEach(([map_id, r]) => {
    const tA = keyOf(keys, r.team_a_id_vlr);
    const tB = keyOf(keys, r.team_b_id_vlr);
    if (!tA || !tB) return;
    init(tA); init(tB);
    const perfA = perfByMapTeam[`${map_id}__${tA}`];
    const perfB = perfByMapTeam[`${map_id}__${tB}`];
    if (perfA) teamStats[tA].retakeDe += perfA.de;
    if (perfB) teamStats[tA].retakePl += perfB.pl;
    if (perfB) teamStats[tB].retakeDe += perfB.de;
    if (perfA) teamStats[tB].retakePl += perfA.pl;

    if (perfA) teamStats[tA].postPlantPl += perfA.pl;
    if (perfB) teamStats[tA].postPlantDe += perfB.de;
    if (perfB) teamStats[tB].postPlantPl += perfB.pl;
    if (perfA) teamStats[tB].postPlantDe += perfA.de;
  });

  // Orb capture: orbs taken over the orbs there were (2 per round, 4 on Fracture), rounds with data only
  for (const o of orbRows) {
    const team = keyOf(keys, o.team_id_vlr);
    if (!team) continue;
    init(team);
    const fracture = o.map?.trim().toLowerCase() === 'fracture';
    teamStats[team].orbs += Number(o.orbs) || 0;
    teamStats[team].orbCap += fracture ? 4 : 2;
    if (fracture) teamStats[team].orbFracture++;
  }

  return teamStats;
}

// Maps Rank on the new main filter (ROADMAP Phase 12): series from round_info (getAllSeriesIds),
// so qualifiers without draft count. Per team and map, wins / played come from every series;
// bans only from the series with a draft (no reduced guard: the NA open qualifier has 72 real
// ones), so the section says how many those are. `teams` (Relevant): only series they played.
// v3: teams by vlr id, keyed by getTeamKeys
export const getMapsMastersStats = versioned('maps-masters-stats-v3', getMapsMastersStats_impl);
async function getMapsMastersStats_impl(
  filters: { tour?: string; bo?: string; dateFrom?: string; dateTo?: string; teams?: string[] }
): Promise<MapsMastersData> {
  const seriesIds = await getAllSeriesIds(filters);
  if (seriesIds.length === 0) return { stats: {}, maps: [], series: 0, draftSeries: 0 };

  type MastersRound = Pick<RoundInfoRow, 'map_id' | 'map' | 'team_a_id_vlr' | 'team_b_id_vlr' | 'rndA' | 'round'>;
  type MastersDraft = Pick<DraftRow, 'series_id' | 'team_id_vlr' | 'rival_id_vlr' | 'bo' | 'team_1_select_1' | 'team_1_select_3' | 'team_2_select_1' | 'team_2_select_3'>;
  const [rounds, idList, keys] = await Promise.all([
    fetchAllBySeries<MastersRound>(seriesIds, (ids, from, to) =>
      supabase.from('round_info').select('map_id, map, team_a_id_vlr, team_b_id_vlr, rndA, round').in('series_id', ids)
        .order('series_id').order('team_map_round_id').range(from, to)
    ),
    fetchAllBySeries<MastersDraft>(seriesIds, (ids, from, to) =>
      supabase.from('draft').select('series_id, team_id_vlr, rival_id_vlr, bo, team_1_select_1, team_1_select_3, team_2_select_1, team_2_select_3')
        .in('series_id', ids).order('series_id').range(from, to)
    ),
    getTeamKeys(),
  ]);
  if (rounds.length === 0) return { stats: {}, maps: [], series: 0, draftSeries: 0 };

  // Última ronda por map_id → define al ganador del mapa
  const mapLastRound: Record<string, MastersRound> = {};
  rounds.forEach((r) => {
    const id = r.map_id;
    if (!id) return;
    if (!mapLastRound[id] || Number(r.round) > Number(mapLastRound[id].round)) mapLastRound[id] = r;
  });

  const stats: Record<string, Record<string, MapWL>> = {};
  const mapTotals: Record<string, number> = {};
  const ensure = (team: string, map: string) => {
    if (!stats[team]) stats[team] = {};
    if (!stats[team][map]) stats[team][map] = { wins: 0, played: 0, bans: 0 };
  };

  Object.values(mapLastRound).forEach((r) => {
    const tA = keyOf(keys, r.team_a_id_vlr);
    const tB = keyOf(keys, r.team_b_id_vlr);
    const map = r.map?.trim();
    if (!tA || !tB || !map) return;
    ensure(tA, map); ensure(tB, map);
    stats[tA][map].played++;
    stats[tB][map].played++;
    if (Number(r.rndA) === 1) stats[tA][map].wins++;
    else stats[tB][map].wins++;
    mapTotals[map] = (mapTotals[map] || 0) + 1;
  });

  // Bans por equipo y mapa (desde el draft).
  // select_1 siempre es un ban; en BO3 select_3 también es ban.
  idList.forEach((d) => {
    const t1 = keyOf(keys, d.team_id_vlr);
    const t2 = keyOf(keys, d.rival_id_vlr);
    const isBo3 = Number(d.bo) === 3;
    const addBan = (team: string | undefined, map: string | null | undefined) => {
      const m = map?.trim();
      if (!team || !m) return;
      ensure(team, m);
      stats[team][m].bans++;
    };
    addBan(t1, d.team_1_select_1);
    addBan(t2, d.team_2_select_1);
    if (isBo3) {
      addBan(t1, d.team_1_select_3);
      addBan(t2, d.team_2_select_3);
    }
  });

  // Mapas ordenados por cantidad de partidas jugadas (desc)
  const maps = Object.keys(mapTotals).sort((a, b) => mapTotals[b] - mapTotals[a] || a.localeCompare(b));
  return { stats, maps, series: seriesIds.length, draftSeries: new Set(idList.map(d => Number(d.series_id))).size };
}

// Mapas jugados por el equipo en orden cronológico, con rondas ganadas/perdidas y
// resultado del mapa (ganador de la última ronda), para la timeline de forma.
export async function getTeamFormTimeline(filters: { team: string; tour?: string; bo?: string; reg?: string[]; last?: string; dateFrom?: string; dateTo?: string }): Promise<FormMapPoint[]> {
  let idQuery = supabase
    .from('draft')
    .select('series_id, date, team, rival, event')
    .not('tour_id', 'in', await getReducedTourList())
    .or(`team.eq."${filters.team}",rival.eq."${filters.team}"`)
    .order('date', { ascending: false });

  if (filters.tour)     idQuery = idQuery.in('tour_id', filters.tour.split(','));
  if (filters.reg && filters.reg.length > 0) idQuery = idQuery.in('reg_id', filters.reg);
  if (filters.bo && filters.bo !== 'all') idQuery = idQuery.eq('bo', parseInt(filters.bo));
  if (filters.dateFrom) idQuery = idQuery.gte('date', filters.dateFrom);
  if (filters.dateTo)   idQuery = idQuery.lte('date', filters.dateTo);
  if (filters.last && filters.last !== 'all') idQuery = idQuery.limit(parseInt(filters.last));

  const { data: seriesList, error } = await idQuery;
  if (error || !seriesList || seriesList.length === 0) return [];

  const seriesInfo: Record<string, { date: string; rival: string; event: string }> = {};
  for (const s of seriesList) {
    seriesInfo[s.series_id] = {
      date: s.date,
      rival: s.team === filters.team ? s.rival : s.team,
      event: s.event ?? '',
    };
  }
  const seriesIds = Object.keys(seriesInfo);

  const rounds = await fetchAllPages<Pick<RoundInfoRow, 'series_id' | 'map_id' | 'map' | 'round' | 'teamA' | 'teamB' | 'rndA' | 'rndB'>>((from, to) =>
    supabase
      .from('round_info')
      .select('series_id, map_id, map, round, teamA, teamB, rndA, rndB')
      .in('series_id', seriesIds)
      .range(from, to)
  );

  const target = filters.team.trim().toLowerCase();
  type MapAgg = { seriesId: string; mapId: string; map: string; roundsWon: number; roundsLost: number; lastRound: number; wonLast: boolean };
  const perMap: Record<string, MapAgg> = {};

  for (const r of rounds) {
    const id = r.map_id;
    if (!id) continue;
    const isTeamA = r.teamA?.trim().toLowerCase() === target;
    const isTeamB = r.teamB?.trim().toLowerCase() === target;
    if (!isTeamA && !isTeamB) continue;

    const wonRound = isTeamA ? Number(r.rndA) === 1 : Number(r.rndB) === 1;
    if (!perMap[id]) {
      perMap[id] = { seriesId: r.series_id, mapId: String(id), map: r.map, roundsWon: 0, roundsLost: 0, lastRound: 0, wonLast: false };
    }
    const agg = perMap[id];
    if (wonRound) agg.roundsWon++; else agg.roundsLost++;
    if (Number(r.round) > agg.lastRound) {
      agg.lastRound = Number(r.round);
      agg.wonLast = wonRound;
    }
  }

  return Object.values(perMap)
    .sort((a, b) => {
      const da = seriesInfo[a.seriesId]?.date ?? '';
      const db = seriesInfo[b.seriesId]?.date ?? '';
      if (da !== db) return da.localeCompare(db);
      if (a.seriesId !== b.seriesId) return a.seriesId.localeCompare(b.seriesId);
      return a.mapId.localeCompare(b.mapId, undefined, { numeric: true });
    })
    .map(a => {
      const info = seriesInfo[a.seriesId] ?? { date: '', rival: '', event: '' };
      return {
        date: info.date,
        rival: info.rival,
        event: info.event,
        map: a.map,
        roundsWon: a.roundsWon,
        roundsLost: a.roundsLost,
        won: a.wonLast,
      };
    });
}
