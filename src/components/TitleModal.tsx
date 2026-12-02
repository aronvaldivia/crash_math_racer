import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CarFront,
  Check,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Copy,
  Disc,
  Flag,
  Flame,
  Gauge,
  Globe,
  Keyboard,
  Link2,
  Lock,
  LogOut,
  Mountain,
  OctagonAlert,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Skull,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GARAGE_CARS, getGarageCarById } from '../game/garageCars';
import {
  CAR_COLOR_PALETTE,
  type PublicRoomListing,
  type RoomState,
} from '../game/netTypes';
import { TRACK_CATALOG, getTrackCatalogItem } from '../game/trackMath';
import type { GameMode, TrackId } from '../game/types';

export type PlayTab = 'solo' | 'online';
type RailSection = 'garage' | 'online' | 'modes' | 'controls';
type OnlineSubTab = 'rooms' | 'create';
type RoomFilter = 'all' | 'open' | 'race' | 'derby' | 'machu_picchu' | 'volcano';

interface TitleModalProps {
  tab: PlayTab;
  onSelectTab: (tab: PlayTab) => void;
  mode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  trackId: TrackId;
  onSelectTrackId: (trackId: TrackId) => void;
  selectedCarId: string;
  onSelectCarId: (carId: string) => void;
  onStartSolo: () => void;
  muted: boolean;
  onToggleMute: () => void;

  // Online Lobby & Public Browser props
  playerName: string;
  onChangePlayerName: (name: string) => void;
  playerColorHex: number;
  onChangePlayerColorHex: (hex: number) => void;
  joinCode: string;
  onChangeJoinCode: (code: string) => void;
  fillWithBots: boolean;
  onChangeFillWithBots: (fill: boolean) => void;
  isPublicRoom: boolean;
  onChangeIsPublicRoom: (isPublic: boolean) => void;
  publicRooms: PublicRoomListing[];
  room: RoomState | null;
  myPlayerId: string | null;
  roomError: string | null;
  isBusy: boolean;
  onCreateRoom: () => void;
  onJoinRoom: (overrideCode?: string) => void;
  onRefreshRooms: () => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onUpdateRoomSettings: (
    mode: GameMode,
    fillWithBots: boolean,
    isPublic?: boolean,
    trackId?: TrackId
  ) => void;
  onStartOnlineRace: () => void;
}

function CarCardSilhouette({
  accentCss,
  wingStyle,
  className = 'h-11 w-full',
}: {
  accentCss: string;
  wingStyle: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 130 48" className={className} aria-hidden="true">
      <ellipse cx="66" cy="41" rx="48" ry="4.5" fill="rgba(0,0,0,0.55)" />
      {wingStyle !== 'ducktail' && (
        <path
          d={
            wingStyle === 'heavy'
              ? 'M16,19 L28,19 L26,24 L14,24 Z'
              : 'M12,15 L29,14 L27,18 L11,18 Z'
          }
          fill="#cbd5e1"
        />
      )}
      <path
        d="M14,33 L16,24 L27,21 L44,12 C56,9 75,9 87,16 L108,21 C116,23 120,27 119,33 L108,35 L20,35 Z"
        fill={accentCss}
      />
      <path
        d="M42,20 L51,12.5 C61,10.5 74,11 84,18 L42,20 Z"
        fill="#0f172a"
        stroke="#475569"
        strokeWidth="1"
      />
      <rect x="20" y="33" width="96" height="3" rx="1" fill="#0f172a" />
      <polygon points="104,23 116,25 113,28 103,26" fill="#fef3c7" />
      <polygon points="15,24 22,23 21,26 14,27" fill="#ef4444" />
      <circle
        cx="35"
        cy="35"
        r="8.2"
        fill="#090d16"
        stroke="#334155"
        strokeWidth="1.5"
      />
      <circle cx="35" cy="35" r="4.2" fill="#94a3b8" />
      <circle
        cx="96"
        cy="35"
        r="8.2"
        fill="#090d16"
        stroke="#334155"
        strokeWidth="1.5"
      />
      <circle cx="96" cy="35" r="4.2" fill="#94a3b8" />
    </svg>
  );
}

export const TitleModal: React.FC<TitleModalProps> = ({
  tab,
  onSelectTab,
  mode,
  onSelectMode,
  trackId,
  onSelectTrackId,
  selectedCarId,
  onSelectCarId,
  onStartSolo,
  muted,
  onToggleMute,
  playerName,
  onChangePlayerName,
  playerColorHex,
  onChangePlayerColorHex,
  joinCode,
  onChangeJoinCode,
  fillWithBots,
  onChangeFillWithBots,
  isPublicRoom,
  onChangeIsPublicRoom,
  publicRooms,
  room,
  myPlayerId,
  roomError,
  isBusy,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
  onLeaveRoom,
  onToggleReady,
  onUpdateRoomSettings,
  onStartOnlineRace,
}) => {
  const [rail, setRail] = useState<RailSection>(tab === 'online' ? 'online' : 'garage');
  const [onlineSubTab, setOnlineSubTab] = useState<OnlineSubTab>(() =>
    joinCode.trim().length >= 4 ? 'create' : 'rooms'
  );
  const [roomFilter, setRoomFilter] = useState<RoomFilter>('all');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (tab === 'online') {
      setRail('online');
    } else if (rail === 'online') {
      setRail('garage');
    }
  }, [tab]);

  useEffect(() => {
    if (!copiedType) return;
    const t = window.setTimeout(() => setCopiedType(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedType]);

  const selectRailSection = (next: RailSection) => {
    setRail(next);
    if (next === 'online') {
      onSelectTab('online');
    } else {
      onSelectTab('solo');
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedType('code');
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleCopyInviteLink = async () => {
    if (!room) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', room.code);
      await navigator.clipboard.writeText(url.toString());
      setCopiedType('link');
    } catch {
      // ignore clipboard errors
    }
  };

  const selectedCar = getGarageCarById(selectedCarId);
  const activeColorCss = `#${playerColorHex.toString(16).padStart(6, '0')}`;

  const isHost = Boolean(room && myPlayerId && room.hostId === myPlayerId);
  const myMember = room?.members.find((m) => m.id === myPlayerId) ?? null;
  const connectedCount = room ? room.members.filter((m) => m.connected).length : 0;
  const allGuestsReady = room
    ? room.members.filter((m) => m.connected && !m.isHost).every((m) => m.ready)
    : false;
  const canHostStart =
    isHost &&
    room !== null &&
    allGuestsReady &&
    (connectedCount >= 2 || room.fillWithBots);

  const filteredRooms = useMemo(() => {
    return publicRooms.filter((item) => {
      if (roomFilter === 'open') {
        return item.status === 'lobby' && item.playerCount < item.maxPlayers;
      }
      if (roomFilter === 'race') {
        return item.mode === 'race';
      }
      if (roomFilter === 'derby') {
        return item.mode === 'derby';
      }
      if (roomFilter === 'machu_picchu') {
        return item.trackId === 'machu_picchu';
      }
      if (roomFilter === 'volcano') {
        return item.trackId === 'volcano';
      }
      return true;
    });
  }, [publicRooms, roomFilter]);

  const activeTrackId: TrackId = room ? room.trackId : trackId;
  const activeTrackMeta = getTrackCatalogItem(activeTrackId);

  const isWideOnlineBrowser = rail === 'online' && !room;

  const specRows: Array<{
    label: string;
    value: string;
    ratio: number;
    icon: React.ReactNode;
  }> = [
    {
      label: 'VELOCIDAD',
      value: `${selectedCar.displayTopKmh} KM/H`,
      ratio: selectedCar.stats.speed / 10,
      icon: <Gauge className="h-3.5 w-3.5 text-slate-300" />,
    },
    {
      label: 'ACELERACIÓN',
      value: selectedCar.stats.accel.toFixed(1),
      ratio: selectedCar.stats.accel / 10,
      icon: <ChevronsRight className="h-3.5 w-3.5 text-slate-300" />,
    },
    {
      label: 'MANEJO',
      value: selectedCar.stats.handling.toFixed(1),
      ratio: selectedCar.stats.handling / 10,
      icon: <Compass className="h-3.5 w-3.5 text-slate-300" />,
    },
    {
      label: 'BLINDAJE',
      value: selectedCar.stats.durability.toFixed(1),
      ratio: selectedCar.stats.durability / 10,
      icon: <Shield className="h-3.5 w-3.5 text-slate-300" />,
    },
    {
      label: 'AGARRE',
      value: selectedCar.stats.grip.toFixed(1),
      ratio: selectedCar.stats.grip / 10,
      icon: <Disc className="h-3.5 w-3.5 text-slate-300" />,
    },
    {
      label: 'FRENADO',
      value: selectedCar.stats.braking.toFixed(1),
      ratio: selectedCar.stats.braking / 10,
      icon: <OctagonAlert className="h-3.5 w-3.5 text-slate-300" />,
    },
  ];

  const headerTitle =
    rail === 'online'
      ? room
        ? `Sala Online · ${room.code}`
        : 'Multijugador Online'
      : rail === 'modes'
        ? 'Modos y Circuitos'
        : rail === 'controls'
          ? 'Controles de Pista'
          : 'Crash Math Racer · Garaje';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between overflow-hidden">
      {/* Studio backdrop scrims: darker full overlay when browsing public rooms grid, left vignette in showroom */}
      {isWideOnlineBrowser ? (
        <div className="pointer-events-none absolute inset-0 bg-[#070d1b]/72" />
      ) : (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[440px] bg-gradient-to-r from-[#060916]/88 via-[#070b1a]/48 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#060916]/75 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#050814]/95 via-[#060a18]/65 to-transparent" />
        </>
      )}

      {/* Top Showroom Header Bar */}
      <header className="pointer-events-auto relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#080d1e]/85 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="h-5 w-1.5 -skew-x-12 bg-amber-400" />
            <span className="h-5 w-1 -skew-x-12 bg-sky-400" />
          </div>
          <h1 className="font-display text-lg font-bold tracking-wide text-slate-100 sm:text-xl">
            {headerTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              const nextTrack: TrackId =
                activeTrackId === 'coastal'
                  ? 'machu_picchu'
                  : activeTrackId === 'machu_picchu'
                    ? 'volcano'
                    : 'coastal';
              if (room && isHost) {
                onUpdateRoomSettings(room.mode, room.fillWithBots, room.isPublic, nextTrack);
              } else if (!room) {
                onSelectTrackId(nextTrack);
              }
            }}
            disabled={Boolean(room) && !isHost}
            title={`Cambiar circuito (${activeTrackMeta.name})`}
            className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-bold transition disabled:opacity-75 whitespace-nowrap shrink-0 ${
              activeTrackId === 'machu_picchu'
                ? 'border-emerald-400/60 bg-emerald-950/75 text-emerald-100 hover:border-emerald-300'
                : activeTrackId === 'volcano'
                  ? 'border-orange-400/65 bg-orange-950/75 text-orange-100 hover:border-orange-300'
                  : 'border-white/15 bg-slate-900/90 text-slate-100 hover:border-sky-400/70'
            }`}
          >
            {activeTrackId === 'machu_picchu' ? (
              <>
                <Mountain className="h-3.5 w-3.5 text-emerald-400" />
                <span>MACHU PICCHU</span>
              </>
            ) : activeTrackId === 'volcano' ? (
              <>
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                <span>VOLCÁN</span>
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                <span>COSTA · PRÁCTICA</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectMode(mode === 'race' ? 'derby' : 'race')}
            disabled={Boolean(room)}
            className="flex items-center gap-2 rounded-md border border-white/15 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-sky-400/70 disabled:opacity-75 whitespace-nowrap shrink-0"
          >
            {mode === 'race' ? (
              <>
                <Flag className="h-3.5 w-3.5 text-sky-400" />
                <span>CARRERA · 3V</span>
              </>
            ) : (
              <>
                <Skull className="h-3.5 w-3.5 text-amber-400" />
                <span>DERBY · 5 KOs</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-slate-900/90 text-slate-200 transition hover:border-sky-400/70 hover:text-white shrink-0"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-sky-300" />
            )}
          </button>

          </div>
      </header>

      {/* Main Middle Stage: Left Icon Rail + Content */}
      <div className="relative z-10 flex min-h-0 flex-1 items-stretch">
        {/* Left Vertical Navigation Rail */}
        <nav
          aria-label="Navegación del garaje"
          className="pointer-events-auto flex w-14 shrink-0 flex-col items-center gap-2 border-r border-white/10 bg-[#080c1c]/90 py-4 sm:w-16"
        >
          {(
            [
              { id: 'garage', label: 'Garaje', icon: CarFront },
              { id: 'online', label: 'Online', icon: Globe },
              { id: 'modes', label: 'Modos', icon: Flag },
              { id: 'controls', label: 'Teclas', icon: Keyboard },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = rail === item.id;
            const disabled = Boolean(room) && item.id !== 'online';
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => selectRailSection(item.id)}
                title={item.label}
                className={`relative flex h-12 w-12 flex-col items-center justify-center gap-0.5 rounded-lg transition ${
                  active
                    ? 'bg-white/12 text-white shadow-inner'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-100 disabled:opacity-35'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-amber-400" />
                )}
                <Icon className={`h-5 w-5 ${active ? 'text-amber-400' : ''}`} />
                <span className="text-[9px] font-bold uppercase tracking-wider">
                  {item.label}
                </span>
                {item.id === 'online' && room && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Wide Public Rooms Card-Grid Browser vs Left Showroom Panel */}
        {isWideOnlineBrowser ? (
          <div className="pointer-events-auto flex min-h-0 flex-1 flex-col justify-between px-4 py-3 sm:px-6 sm:py-4">
            {/* Top Browser Header Strip (<< Back | SALAS PÚBLICAS / CREAR O CÓDIGO | Apodo & Color) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => selectRailSection('garage')}
                  title="Volver al Garaje"
                  className="flex h-10 w-12 -skew-x-12 items-center justify-center rounded-sm border border-white/20 bg-[#1a2944]/95 text-slate-100 shadow transition hover:border-sky-400 hover:text-white shrink-0"
                >
                  <ChevronsLeft className="h-5 w-5 skew-x-12" />
                </button>

                {/* Segmented Tabs matching reference MY CARS | STORAGE */}
                <div className="flex overflow-hidden rounded-sm border border-sky-300/35 bg-[#101c33]/95">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineSubTab('rooms');
                      onRefreshRooms();
                    }}
                    className={`flex items-center gap-2 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider transition sm:px-6 sm:text-sm whitespace-nowrap shrink-0 ${
                      onlineSubTab === 'rooms'
                        ? 'border-t-2 border-sky-200 bg-gradient-to-b from-sky-400/75 to-sky-600/80 text-white shadow-inner'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Globe className="h-4 w-4" />
                    <span>SALAS PÚBLICAS ({publicRooms.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlineSubTab('create')}
                    className={`flex items-center gap-2 border-l border-white/15 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider transition sm:px-6 sm:text-sm whitespace-nowrap shrink-0 ${
                      onlineSubTab === 'create'
                        ? 'border-t-2 border-sky-200 bg-gradient-to-b from-sky-400/75 to-sky-600/80 text-white shadow-inner'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>CREAR / CÓDIGO</span>
                  </button>
                </div>
              </div>

              {/* Compact Profile + Refresh Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-white/15 bg-[#0e172a]/92 px-3 py-1.5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  PILOTO
                </span>
                <input
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Ej. Aron"
                  className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-white outline-none focus:border-sky-400 sm:w-32"
                />
                <div className="flex items-center gap-1 pl-1">
                  {CAR_COLOR_PALETTE.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      onClick={() => onChangePlayerColorHex(opt.colorHex)}
                      className={`h-4 w-4 rounded-sm border transition ${
                        opt.colorHex === playerColorHex
                          ? 'scale-110 border-white ring-1 ring-sky-400'
                          : 'border-slate-700 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: opt.colorCss }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  title="Actualizar lista de salas"
                  className="ml-1 flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-sky-300 transition hover:border-sky-400 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Actualizar</span>
                </button>
              </div>
            </div>

            {roomError && (
              <div className="mt-2 rounded-md border border-rose-500/70 bg-rose-950/90 px-3 py-2 text-xs font-bold text-rose-200">
                {roomError}
              </div>
            )}

            {/* Main Browser Body */}
            {onlineSubTab === 'rooms' ? (
              <>
                <div className="my-3 min-h-0 flex-1 overflow-y-auto pr-1 no-scrollbar">
                  {filteredRooms.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {filteredRooms.map((item) => {
                        const isFull = item.playerCount >= item.maxPlayers;
                        const isRacing = item.status === 'racing';
                        const isJoinable = !isFull && !isRacing && !isBusy;
                        return (
                          <button
                            key={item.code}
                            type="button"
                            disabled={!isJoinable}
                            onClick={() => onJoinRoom(item.code)}
                            className={`group relative flex h-[176px] flex-col justify-between overflow-hidden rounded-sm border text-left transition ${
                              isJoinable
                                ? 'border-sky-400/70 bg-gradient-to-br from-[#1d3556]/95 via-[#13243e]/95 to-[#0a1222]/98 shadow-[0_0_22px_rgba(56,189,248,0.18)] hover:border-sky-300 hover:shadow-[0_0_26px_rgba(56,189,248,0.34)]'
                                : 'cursor-not-allowed border-slate-700/75 bg-gradient-to-br from-[#162033]/90 to-[#090f1c]/95 opacity-75'
                            }`}
                          >
                            {/* Subtle blueprint grid lines matching screenshot card backdrop */}
                            <div
                              className="pointer-events-none absolute inset-0 opacity-20"
                              style={{
                                backgroundImage:
                                  'linear-gradient(to right, rgba(125,211,252,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(125,211,252,0.22) 1px, transparent 1px)',
                                backgroundSize: '26px 26px',
                              }}
                            />

                            {/* Card Top Title + Host / Code */}
                            <div className="relative z-10 flex items-start justify-between gap-2 px-3 pt-2.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 truncate font-display text-sm font-bold uppercase tracking-wider text-sky-200">
                                  <span>{item.mode === 'race' ? 'CARRERA · 3V' : 'DERBY · 5 KOs'}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${
                                      item.trackId === 'machu_picchu'
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : item.trackId === 'volcano'
                                          ? 'bg-orange-500/20 text-orange-300'
                                          : 'bg-sky-500/15 text-sky-300'
                                    }`}
                                  >
                                    {item.trackId === 'machu_picchu'
                                      ? 'MACHU PICCHU'
                                      : item.trackId === 'volcano'
                                        ? 'VOLCÁN'
                                        : 'COSTA'}
                                  </span>
                                </div>
                                <div className="truncate text-xs font-semibold text-slate-200">
                                  Host: {item.hostName}
                                </div>
                              </div>
                              <span className="rounded bg-slate-950/80 px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-widest text-amber-300 border border-white/10 shrink-0">
                                #{item.code}
                              </span>
                            </div>

                            {/* Center Car Silhouette */}
                            <div className="relative z-10 px-4 pt-1 transition-transform duration-200 group-hover:scale-[1.04]">
                              <CarCardSilhouette
                                accentCss={item.hostColorCss}
                                wingStyle={item.mode === 'derby' ? 'heavy' : 'gt'}
                                className="h-14 w-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.65)]"
                              />
                            </div>

                            {/* Bottom Info & Corner Capacity Readout (like 247 PR in reference) */}
                            <div className="relative z-10 flex items-end justify-between gap-2 border-t border-white/10 bg-[#070d1a]/88 px-3 py-2">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  {isRacing ? (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 whitespace-nowrap shrink-0">
                                      EN PISTA
                                    </span>
                                  ) : isFull ? (
                                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-300 whitespace-nowrap shrink-0">
                                      LLENA
                                    </span>
                                  ) : (
                                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 whitespace-nowrap shrink-0">
                                      UNIRSE
                                    </span>
                                  )}
                                  {item.fillWithBots && (
                                    <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-slate-300 whitespace-nowrap shrink-0">
                                      BOTS IA
                                    </span>
                                  )}
                                </div>

                                {/* 6 Seat Occupancy Dots */}
                                <div className="flex items-center gap-1">
                                  {Array.from({ length: item.maxPlayers }).map((_, idx) => {
                                    const seatColor = item.memberColors[idx];
                                    return (
                                      <span
                                        key={`seat-${idx}`}
                                        className={`h-2 w-2 rounded-full border ${
                                          seatColor
                                            ? 'border-white/60'
                                            : 'border-slate-600 bg-transparent'
                                        }`}
                                        style={
                                          seatColor
                                            ? { backgroundColor: seatColor }
                                            : undefined
                                        }
                                      />
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Reference-style bold numeric corner metric */}
                              <div className="flex items-end gap-1 leading-none">
                                <span className="font-display text-2xl font-bold tracking-tight text-white tabular-nums">
                                  {item.playerCount}/{item.maxPlayers}
                                </span>
                                <span className="pb-0.5 text-[9px] font-black tracking-widest text-sky-300 [writing-mode:vertical-rl]">
                                  JUG
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-md border border-white/10 bg-[#0b1326]/90 p-6 text-center">
                      <Globe className="h-10 w-10 text-sky-400/80" />
                      <h3 className="mt-3 font-display text-lg font-bold uppercase tracking-wide text-white">
                        {publicRooms.length === 0
                          ? 'No hay salas públicas activas ahora mismo'
                          : 'No hay salas en esta categoría'}
                      </h3>
                      <p className="mt-1 max-w-md text-xs text-slate-300">
                        Crea una sala pública para que otros pilotos conectados puedan verla y entrar al instante, o únete con un código privado.
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            onChangeIsPublicRoom(true);
                            onCreateRoom();
                          }}
                          className="flex items-center gap-2 rounded-md bg-amber-400 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                          <span>CREAR SALA PÚBLICA</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlineSubTab('create')}
                          className="flex items-center gap-2 rounded-md border border-sky-400/60 bg-sky-950/70 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-sky-200 transition hover:bg-sky-900/80"
                        >
                          <span>UNIRSE CON CÓDIGO</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Category Filter Strip matching ALL CARS | STREET | ... */}
                <div className="flex flex-wrap items-stretch overflow-hidden rounded-sm border border-white/15 bg-[#0e172b]/95">
                  {(
                    [
                      { id: 'all', label: 'TODAS' },
                      { id: 'open', label: 'DISPONIBLES' },
                      { id: 'race', label: 'CARRERA 3V' },
                      { id: 'derby', label: 'DERBY 5 KOs' },
                      { id: 'machu_picchu', label: 'MACHU PICCHU' },
                      { id: 'volcano', label: 'VOLCÁN' },
                    ] as const
                  ).map((filterItem, index) => {
                    const active = roomFilter === filterItem.id;
                    return (
                      <button
                        key={filterItem.id}
                        type="button"
                        onClick={() => setRoomFilter(filterItem.id)}
                        className={`flex-1 min-w-[110px] px-3 py-2 font-display text-xs font-bold uppercase tracking-wider transition whitespace-nowrap ${
                          index > 0 ? 'border-l border-white/10' : ''
                        } ${
                          active
                            ? 'border-t-2 border-sky-300 bg-gradient-to-b from-sky-400/35 to-sky-700/35 text-white'
                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {filterItem.label}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              /* CREAR / CÓDIGO Sub-Tab */
              <div className="my-3 grid flex-1 items-start gap-4 overflow-y-auto md:grid-cols-2 no-scrollbar">
                {/* Create Room Card */}
                <div className="space-y-3 rounded-lg border border-sky-400/35 bg-[#0b1326]/95 p-5 shadow-2xl">
                  <div>
                    <h2 className="font-display text-xl font-bold italic uppercase tracking-wide text-sky-300">
                      CREAR NUEVA SALA
                    </h2>
                    <p className="text-xs text-slate-300">
                      Configura el modo, visibilidad y si deseas completar cupos con bots IA.
                    </p>
                  </div>

                  {/* Mode Selector */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectMode('race')}
                      className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold transition ${
                        mode === 'race'
                          ? 'border-sky-400 bg-sky-950/80 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5 text-sky-400" />
                      <span>Carrera 3V</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectMode('derby')}
                      className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold transition ${
                        mode === 'derby'
                          ? 'border-amber-400 bg-amber-950/80 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Skull className="h-3.5 w-3.5 text-amber-400" />
                      <span>Derby 5 KOs</span>
                    </button>
                  </div>

                  {/* Circuit / Map Selector */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {TRACK_CATALOG.map((t) => {
                      const active = trackId === t.id;
                      const isMachu = t.id === 'machu_picchu';
                      const isVolcano = t.id === 'volcano';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onSelectTrackId(t.id)}
                          className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-left transition ${
                            active
                              ? isMachu
                                ? 'border-emerald-400 bg-emerald-950/70 text-white'
                                : isVolcano
                                  ? 'border-orange-400 bg-orange-950/70 text-white'
                                  : 'border-sky-400 bg-sky-950/75 text-white'
                              : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {isMachu ? (
                            <Mountain className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          ) : isVolcano ? (
                            <Flame className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                          ) : (
                            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold">{t.name}</div>
                            <div className="truncate text-[10px] text-slate-300">
                              {t.difficulty}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Public vs Private Visibility Selector */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeIsPublicRoom(true)}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left transition ${
                        isPublicRoom
                          ? 'border-emerald-400 bg-emerald-950/60 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div>
                        <div className="text-xs font-bold">Pública</div>
                        <div className="text-[10px] text-slate-300">
                          Visible en Salas Públicas
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeIsPublicRoom(false)}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left transition ${
                        !isPublicRoom
                          ? 'border-amber-400 bg-amber-950/55 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <div className="text-xs font-bold">Privada</div>
                        <div className="text-[10px] text-slate-300">
                          Solo con código o enlace
                        </div>
                      </div>
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-md border border-slate-800 bg-slate-900/75 px-3 py-2 text-xs font-semibold text-slate-200">
                    <span className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-sky-400" />
                      <span>Completar cupos vacíos con Bots IA</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={fillWithBots}
                      onChange={(e) => onChangeFillWithBots(e.target.checked)}
                      className="h-4 w-4 accent-sky-400"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onCreateRoom}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-400 py-3 font-display text-sm font-bold uppercase tracking-wider text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isPublicRoom ? 'CREAR SALA PÚBLICA' : 'CREAR SALA PRIVADA'}
                    </span>
                  </button>
                </div>

                {/* Join by Code Card */}
                <div className="space-y-3 rounded-lg border border-white/15 bg-[#0b1326]/95 p-5 shadow-2xl">
                  <div>
                    <h2 className="font-display text-xl font-bold italic uppercase tracking-wide text-amber-300">
                      UNIRSE CON CÓDIGO
                    </h2>
                    <p className="text-xs text-slate-300">
                      Ingresa el código de 5 caracteres que compartió tu amigo (para salas privadas o públicas).
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) =>
                        onChangeJoinCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                        )
                      }
                      placeholder="EJ. K7M9P"
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-base font-bold tracking-[0.22em] text-amber-300 uppercase outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={isBusy || joinCode.trim().length < 4}
                      onClick={() => onJoinRoom()}
                      className="rounded-lg bg-amber-400 px-5 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 transition hover:bg-amber-300 disabled:opacity-45"
                    >
                      UNIRSE
                    </button>
                  </div>

                  <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3 text-xs leading-relaxed text-slate-300">
                    También puedes abrir la pestaña <strong className="text-sky-300">Salas Públicas</strong> para ver todas las partidas abiertas en vivo y entrar con un solo clic.
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Left Showroom Panel (Garage Specs / Active Online Lobby / Modes / Controls) */
          <div className="pointer-events-auto flex w-full max-w-[365px] flex-col justify-center overflow-y-auto px-4 py-3 no-scrollbar sm:max-w-[420px] sm:px-7">
            {rail === 'garage' && (
              <div className="space-y-3">
                <div>
                  <h2 className="font-display text-3xl font-bold italic uppercase tracking-wide text-white drop-shadow sm:text-4xl">
                    {selectedCar.name}
                  </h2>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="rounded-[3px] border border-amber-400/80 bg-amber-400/15 px-2 py-0.5 font-display text-[11px] font-bold tracking-wider text-amber-300">
                      {selectedCar.badges[0]}
                    </span>
                    <span className="rounded-[3px] border border-emerald-400/75 bg-emerald-500/20 px-2 py-0.5 font-display text-[11px] font-bold tracking-wider text-emerald-300">
                      {selectedCar.badges[1]}
                    </span>
                    <span className="rounded-[3px] border border-slate-400/60 bg-slate-700/40 px-2 py-0.5 font-display text-[11px] font-bold tracking-wider text-slate-200">
                      {selectedCar.badges[2]}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300/90">
                    {selectedCar.tagline}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {specRows.map((row) => (
                    <div
                      key={row.label}
                      className="relative overflow-hidden rounded-[4px] border border-white/10 bg-slate-900/65 px-3 py-1.5"
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-slate-400/25 transition-all duration-300"
                        style={{ width: `${Math.round(row.ratio * 100)}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 font-display font-bold tracking-wider text-slate-100">
                          {row.icon}
                          <span>{row.label}</span>
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums text-white">
                          {row.value}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                  <div>
                    <div className="font-display text-3xl font-bold italic leading-none tracking-wide text-amber-400 tabular-nums">
                      {selectedCar.maxHp} HP
                    </div>
                    <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      ARRASTRA EL AUTO PARA GIRAR 360°
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      PINTURA
                    </span>
                    <div className="flex gap-1.5">
                      {CAR_COLOR_PALETTE.map((opt) => {
                        const active = opt.colorHex === playerColorHex;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.label}
                            onClick={() => onChangePlayerColorHex(opt.colorHex)}
                            className={`h-5 w-5 rounded-[4px] border transition ${
                              active
                                ? 'scale-110 border-white ring-2 ring-amber-400'
                                : 'border-white/25 opacity-80 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: opt.colorCss }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {rail === 'online' && room && (
              <div className="space-y-3 rounded-xl border border-sky-500/35 bg-[#090e1f]/94 p-4 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-950/35 px-3 py-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-sky-300">
                      <span>CÓDIGO DE SALA</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          room.isPublic
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {room.isPublic ? 'PÚBLICA' : 'PRIVADA'}
                      </span>
                    </div>
                    <div className="font-mono text-xl font-bold tracking-[0.22em] text-white">
                      {room.code}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-sky-400"
                    >
                      {copiedType === 'code' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 text-sky-400" />
                      )}
                      <span>{copiedType === 'code' ? 'Copiado' : 'Código'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyInviteLink}
                      className="flex items-center gap-1 rounded-md border border-sky-500/50 bg-sky-500/20 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/30"
                    >
                      {copiedType === 'link' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Link2 className="h-3 w-3 text-sky-300" />
                      )}
                      <span>{copiedType === 'link' ? 'Copiado' : 'Enlace'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-rose-300 hover:border-rose-400"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Salir</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex gap-1">
                    {CAR_COLOR_PALETTE.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() => onChangePlayerColorHex(opt.colorHex)}
                        className={`h-4 w-4 rounded border ${
                          opt.colorHex === playerColorHex
                            ? 'scale-110 border-white ring-1 ring-sky-400'
                            : 'border-slate-700 opacity-80'
                        }`}
                        style={{ backgroundColor: opt.colorCss }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1 font-bold text-slate-300 tabular-nums">
                    <Users className="h-3.5 w-3.5 text-sky-400" />
                    <span>
                      {room.members.length}/{room.maxPlayers}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {Array.from({ length: room.maxPlayers }).map((_, idx) => {
                    const member = room.members[idx];
                    if (!member) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="flex items-center justify-between rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-2.5 py-1.5 text-[11px] text-slate-500"
                        >
                          <span>{room.fillWithBots ? 'Bot IA' : 'Libre'}</span>
                          {room.fillWithBots && <Bot className="h-3 w-3 text-slate-600" />}
                        </div>
                      );
                    }
                    const isMe = member.id === myPlayerId;
                    return (
                      <div
                        key={member.id}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                          isMe
                            ? 'border-sky-500/70 bg-slate-900'
                            : 'border-slate-800 bg-slate-900/80'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                            style={{ backgroundColor: member.colorCss }}
                          />
                          <span className="truncate text-[11px] font-bold text-white">
                            {member.name}
                            {isMe ? ' (TÚ)' : ''}
                          </span>
                        </div>
                        {member.isHost ? (
                          <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-black text-amber-300">
                            HOST
                          </span>
                        ) : member.ready ? (
                          <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-black text-emerald-300">
                            LISTO
                          </span>
                        ) : (
                          <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] font-bold text-slate-400">
                            ESPERA
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {TRACK_CATALOG.map((t) => {
                    const active = room.trackId === t.id;
                    const isMachu = t.id === 'machu_picchu';
                    const isVolcano = t.id === 'volcano';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() =>
                          onUpdateRoomSettings(room.mode, room.fillWithBots, room.isPublic, t.id)
                        }
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left transition disabled:opacity-80 ${
                          active
                            ? isMachu
                              ? 'border-emerald-400 bg-emerald-950/70 text-white'
                              : isVolcano
                                ? 'border-orange-400 bg-orange-950/70 text-white'
                                : 'border-sky-400 bg-sky-950/80 text-white'
                            : 'border-slate-700 bg-slate-950 text-slate-400'
                        }`}
                      >
                        {isMachu ? (
                          <Mountain className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : isVolcano ? (
                          <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                        ) : (
                          <Compass className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-bold">{t.name}</div>
                          <div className="truncate text-[9px] text-slate-300">{t.difficulty}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        onUpdateRoomSettings('race', room.fillWithBots, room.isPublic, room.trackId)
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                        room.mode === 'race'
                          ? 'border-sky-400 bg-sky-950/80 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Carrera 3V
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        onUpdateRoomSettings('derby', room.fillWithBots, room.isPublic, room.trackId)
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                        room.mode === 'derby'
                          ? 'border-amber-400 bg-amber-950/70 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Derby 5 KOs
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        onUpdateRoomSettings(
                          room.mode,
                          room.fillWithBots,
                          !room.isPublic,
                          room.trackId
                        )
                      }
                      title={
                        isHost
                          ? 'Cambiar visibilidad de sala'
                          : 'Solo el host puede cambiar la visibilidad'
                      }
                      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
                        room.isPublic
                          ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                          : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
                      } disabled:opacity-75`}
                    >
                      {room.isPublic ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      <span>{room.isPublic ? 'Pública' : 'Privada'}</span>
                    </button>

                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
                      <input
                        type="checkbox"
                        disabled={!isHost}
                        checked={room.fillWithBots}
                        onChange={(e) =>
                          onUpdateRoomSettings(
                            room.mode,
                            e.target.checked,
                            room.isPublic,
                            room.trackId
                          )
                        }
                        className="h-3.5 w-3.5 accent-sky-400"
                      />
                      <span>Bots</span>
                    </label>
                  </div>
                </div>

                {roomError && (
                  <div className="rounded-lg border border-rose-500/70 bg-rose-950/80 px-3 py-2 text-xs font-bold text-rose-200">
                    {roomError}
                  </div>
                )}
              </div>
            )}

            {rail === 'modes' && (
              <div className="space-y-3 rounded-xl border border-white/15 bg-[#090e1f]/92 p-4 shadow-2xl">
                <div>
                  <h2 className="font-display text-lg font-bold italic uppercase tracking-wide text-white">
                    CIRCUITO DE PISTA
                  </h2>
                  <div className="mt-1.5 space-y-2">
                    {TRACK_CATALOG.map((t) => {
                      const active = trackId === t.id;
                      const isMachu = t.id === 'machu_picchu';
                      const isVolcano = t.id === 'volcano';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onSelectTrackId(t.id)}
                          className={`flex w-full items-start gap-3 rounded-lg border-2 p-2.5 text-left transition ${
                            active
                              ? isMachu
                                ? 'border-emerald-400 bg-emerald-950/55 text-white'
                                : isVolcano
                                  ? 'border-orange-400 bg-orange-950/55 text-white'
                                  : 'border-sky-400 bg-sky-950/65 text-white'
                              : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {isMachu ? (
                            <Mountain className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                          ) : isVolcano ? (
                            <Flame className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
                          ) : (
                            <Compass className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-sm font-bold uppercase">
                                {t.name}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  isMachu
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : isVolcano
                                      ? 'bg-orange-500/20 text-orange-300'
                                      : 'bg-sky-500/20 text-sky-300'
                                }`}
                              >
                                {t.difficulty}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                              {t.subtitle}
                            </p>
                            <div className="mt-1 text-[10px] font-semibold text-amber-300/90">
                              {t.features.join(' · ')}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-sm font-bold italic uppercase tracking-wide text-slate-200">
                    MODO DE JUEGO
                  </h3>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectMode('race')}
                      className={`flex items-center gap-2 rounded-lg border-2 p-2.5 text-left transition ${
                        mode === 'race'
                          ? 'border-sky-400 bg-sky-950/65 text-white'
                          : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Flag className="h-4 w-4 shrink-0 text-sky-400" />
                      <div>
                        <div className="font-display text-xs font-bold">CARRERA · 3V</div>
                        <div className="text-[10px] text-slate-300">Cruza primero la meta</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMode('derby')}
                      className={`flex items-center gap-2 rounded-lg border-2 p-2.5 text-left transition ${
                        mode === 'derby'
                          ? 'border-amber-400 bg-amber-950/60 text-white'
                          : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Skull className="h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <div className="font-display text-xs font-bold">DERBY · 5 KOs</div>
                        <div className="text-[10px] text-slate-300">Destruye 5 rivales</div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {rail === 'controls' && (
              <div className="space-y-2.5 rounded-xl border border-white/15 bg-[#090e1f]/90 p-4 shadow-2xl">
                <h2 className="font-display text-xl font-bold italic uppercase tracking-wide text-white">
                  CONTROLES
                </h2>
                <div className="space-y-1.5 text-xs">
                  {[
                    ['WASD / Flechas', 'Acelerar, frenar y girar'],
                    ['Espacio', 'Derrape turbo en curva'],
                    ['1 · 2 · 3', 'Responder cálculo matemático'],
                    ['Q · E · R', 'Activar ranura de poder'],
                    ['Clic Minimapa', 'Apuntar Meteoro o Trueno'],
                    ['Esc / M', 'Pausa / Silenciar audio'],
                  ].map(([key, desc]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-slate-900/80 px-3 py-1.5"
                    >
                      <span className="font-mono font-bold text-amber-300">{key}</span>
                      <span className="text-right text-slate-300">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Footer: Vehicle Strip (hidden on wide Public Rooms Browser) + Action CTAs */}
      <footer className="pointer-events-auto relative z-10 flex flex-col gap-3 px-4 pb-4 pt-2 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
        {!isWideOnlineBrowser ? (
          <div className="flex min-w-0 flex-1 gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {GARAGE_CARS.map((car) => {
              const isSelected = car.id === selectedCar.id;
              const cardAccent = isSelected ? activeColorCss : car.defaultColorCss;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => {
                    onSelectCarId(car.id);
                    if (rail !== 'garage' && !room) {
                      selectRailSection('garage');
                    }
                  }}
                  className={`group flex w-[144px] shrink-0 flex-col justify-between rounded-lg border-2 p-2.5 text-left transition sm:w-[162px] ${
                    isSelected
                      ? 'border-white bg-gradient-to-b from-indigo-900/75 to-[#0b1024]/95 shadow-[0_0_24px_rgba(99,102,241,0.35)]'
                      : 'border-white/15 bg-gradient-to-b from-slate-800/45 to-[#090d1b]/90 hover:border-white/40'
                  }`}
                >
                  <div className="truncate font-display text-xs font-bold italic uppercase tracking-wide text-white">
                    {car.name}
                  </div>

                  <div className="my-1">
                    <CarCardSilhouette
                      accentCss={cardAccent}
                      wingStyle={car.wingStyle}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                    <span className="text-slate-300">{car.displayTopKmh} KM/H</span>
                    <span className="text-amber-400">{car.maxHp} HP</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
            <span>
              Salas actualizadas en vivo · Elige una sala para entrar directo o crea la tuya.
            </span>
          </div>
        )}

        {/* Bottom-Right Cyan + Yellow Action Buttons */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 pb-1">
          {rail !== 'online' ? (
            <button
              type="button"
              onClick={() => selectRailSection('online')}
              className="flex h-12 items-center gap-2 rounded-lg bg-sky-400 px-5 font-display text-sm font-bold uppercase tracking-wider text-slate-950 shadow-lg transition hover:bg-sky-300 whitespace-nowrap shrink-0"
            >
              <Globe className="h-4 w-4" />
              <span>MULTIJUGADOR</span>
            </button>
          ) : (
            !room && (
              <button
                type="button"
                onClick={() => selectRailSection('garage')}
                className="flex h-12 items-center gap-2 rounded-lg bg-sky-400 px-5 font-display text-sm font-bold uppercase tracking-wider text-slate-950 shadow-lg transition hover:bg-sky-300 whitespace-nowrap shrink-0"
              >
                <CarFront className="h-4 w-4" />
                <span>GARAJE SOLO</span>
              </button>
            )
          )}

          {rail === 'online' && room ? (
            isHost ? (
              <button
                type="button"
                disabled={!canHostStart}
                onClick={onStartOnlineRace}
                className="flex h-12 items-center gap-2 rounded-lg bg-amber-400 px-6 font-display text-base font-bold uppercase tracking-wider text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                <span>
                  {!allGuestsReady
                    ? 'ESPERANDO LISTOS...'
                    : !room.fillWithBots && connectedCount < 2
                      ? 'FALTA JUGADOR'
                      : '¡INICIAR SALA!'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleReady(!myMember?.ready)}
                className={`flex h-12 items-center gap-2 rounded-lg px-6 font-display text-base font-bold uppercase tracking-wider shadow-lg transition whitespace-nowrap shrink-0 ${
                  myMember?.ready
                    ? 'border-2 border-emerald-400 bg-emerald-950/90 text-emerald-300'
                    : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                }`}
              >
                <UserCheck className="h-4 w-4" />
                <span>{myMember?.ready ? 'LISTO ✓' : 'MARCAR LISTO'}</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={rail === 'online' ? onCreateRoom : onStartSolo}
              className="flex h-12 items-center gap-2.5 rounded-lg bg-amber-400 px-7 font-display text-base font-bold uppercase tracking-wider text-slate-950 shadow-[0_6px_28px_rgba(250,204,21,0.35)] transition hover:bg-amber-300 active:scale-[0.99] whitespace-nowrap shrink-0"
            >
              <Play className="h-5 w-5 fill-slate-950" />
              <span>{rail === 'online' ? 'CREAR SALA' : '¡ARRANCAR!'}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
