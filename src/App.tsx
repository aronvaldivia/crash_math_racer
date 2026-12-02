/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { PauseOverModal } from './components/PauseOverModal';
import { PlayTab, TitleModal } from './components/TitleModal';
import { soundEngine } from './game/audio';
import { CrashCarEngine } from './game/engine';
import { GARAGE_CARS, getGarageCarById } from './game/garageCars';
import { multiplayerClient } from './game/netClient';
import { CAR_COLOR_PALETTE, type PublicRoomListing, type RoomState } from './game/netTypes';
import {
  GameMode,
  GamePhase,
  HudSnapshot,
  MathChallengeState,
  TrackId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  hp: 160,
  maxHp: 160,
  speedKmh: 0,
  kills: 0,
  score: 0,
  lap: 1,
  totalLaps: 3,
  position: 1,
  totalCars: 6,
  activePower: null,
  powerTimer: 0,
  powerMaxTimer: 1,
  slowTimer: 0,
  isAirborne: false,
  inventory: [],
  targetingSlot: null,
  targetingPower: null,
  isDrifting: false,
  isRespawning: false,
  respawnTimer: 0,
  bannerText: null,
  bannerColor: '#38bdf8',
  damageFlash: 0,
  raceElapsed: 0,
  mathSolved: 0,
  mathAttempts: 0,
  winnerName: null,
  countdownStep: -1,
};

const INITIAL_MATH: MathChallengeState = {
  active: false,
  card: null,
  timeRemaining: 0,
  maxTime: 7,
  feedback: null,
};

function getInitialRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room') ?? '';
    return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  } catch {
    return '';
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CrashCarEngine | null>(null);

  const initialUrlCode = getInitialRoomCodeFromUrl();

  const [phase, setPhase] = useState<GamePhase>('title');
  const [mode, setMode] = useState<GameMode>('race');
  const [trackId, setTrackId] = useState<TrackId>('coastal');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [math, setMath] = useState<MathChallengeState>(INITIAL_MATH);

  // Online multiplayer & garage selection state
  const [playTab, setPlayTab] = useState<PlayTab>(initialUrlCode ? 'online' : 'solo');
  const [selectedCarId, setSelectedCarId] = useState<string>(GARAGE_CARS[0].id);
  const [playerName, setPlayerName] = useState('Piloto');
  const [playerColorHex, setPlayerColorHex] = useState<number>(CAR_COLOR_PALETTE[0].colorHex);
  const [joinCode, setJoinCode] = useState(initialUrlCode);
  const [fillWithBots, setFillWithBots] = useState(true);
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isRoomBusy, setIsRoomBusy] = useState(false);
  const [isOnlineRace, setIsOnlineRace] = useState(false);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new CrashCarEngine(mountEl, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMathChange: (nextMath) => setMath(nextMath),
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onSendInput: (throttle, steer, handbrake) =>
        multiplayerClient.sendInput(throttle, steer, handbrake),
      onSendMathAnswer: (choiceIndex) =>
        multiplayerClient.sendMathAnswer(choiceIndex),
      onSendActivateSlot: (slotIndex) =>
        multiplayerClient.sendActivateSlot(slotIndex),
      onSendCastTargeted: (slotIndex, worldX, worldZ) =>
        multiplayerClient.sendCastTargeted(slotIndex, worldX, worldZ),
    });
    engineRef.current = engine;

    multiplayerClient.setHandlers({
      onPublicRooms: (rooms) => {
        setPublicRooms(rooms);
      },
      onRoomJoined: (playerId, joinedRoom) => {
        setIsRoomBusy(false);
        setRoomError(null);
        setMyPlayerId(playerId);
        setRoom(joinedRoom);
        setMode(joinedRoom.mode);
        setTrackId(joinedRoom.trackId);
        setPlayTab('online');
      },
      onRoomState: (nextRoom) => {
        setRoom(nextRoom);
        setMode(nextRoom.mode);
        setTrackId(nextRoom.trackId);
      },
      onRoomLeft: () => {
        setIsRoomBusy(false);
        setRoom(null);
        setMyPlayerId(null);
        setIsOnlineRace(false);
      },
      onRoomError: (message) => {
        setIsRoomBusy(false);
        setRoomError(message);
      },
      onRaceStarted: (payload) => {
        setRoomError(null);
        setIsOnlineRace(true);
        setMode(payload.mode);
        setTrackId(payload.trackId);
        engine.startOnlineRace(payload);
      },
      onRaceSnapshot: (payload) => {
        engine.applyOnlineSnapshot(payload);
      },
      onMathPrompt: (payload) => {
        engine.applyOnlineMathPrompt(payload);
      },
      onMathResult: (payload) => {
        engine.applyOnlineMathResult(payload);
      },
      onInventorySync: (inventory) => {
        engine.syncOnlineInventory(inventory);
      },
      onReturnedToLobby: (nextRoom) => {
        setIsOnlineRace(false);
        setRoom(nextRoom);
        setMode(nextRoom.mode);
        setTrackId(nextRoom.trackId);
        setPlayTab('online');
        engine.returnToTitle();
      },
    });

    if (initialUrlCode) {
      multiplayerClient.connect();
      multiplayerClient.listRooms();
    }

    return () => {
      multiplayerClient.disconnect();
      engine.dispose();
      engineRef.current = null;
      soundEngine.dispose();
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setTitleEnterEnabled(playTab === 'solo' && !room);
    }
  }, [playTab, room]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setShowroomPreview(selectedCarId, playerColorHex);
    }
  }, [selectedCarId, playerColorHex]);

  useEffect(() => {
    if (engineRef.current && !isOnlineRace) {
      engineRef.current.setTrackId(trackId);
    }
  }, [trackId, isOnlineRace]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(
        phase === 'playing' ? minimapRef.current : null
      );
    }
  }, [phase]);

  const handleToggleMute = () => {
    soundEngine.unlock();
    setMuted(soundEngine.toggleMute());
  };

  const handleSelectCarId = (carId: string) => {
    const spec = getGarageCarById(carId);
    setSelectedCarId(spec.id);
    if (!room) {
      setPlayerColorHex(spec.defaultColorHex);
    }
  };

  const handlePlayerColorChange = (hex: number) => {
    setPlayerColorHex(hex);
    if (room) {
      multiplayerClient.updateProfile(playerName, hex);
    }
  };

  const handlePlayerNameChange = (nextName: string) => {
    setPlayerName(nextName);
    if (room) {
      multiplayerClient.updateProfile(nextName, playerColorHex);
    }
  };

  const handleCreateRoom = () => {
    soundEngine.unlock();
    setRoomError(null);
    setIsRoomBusy(true);
    multiplayerClient.createRoom(
      playerName,
      playerColorHex,
      mode,
      fillWithBots,
      isPublicRoom,
      trackId
    );
  };

  const handleJoinRoom = (overrideCode?: string) => {
    soundEngine.unlock();
    const codeToUse = (overrideCode ?? joinCode).trim();
    if (codeToUse.length < 4) return;
    setRoomError(null);
    setIsRoomBusy(true);
    multiplayerClient.joinRoom(codeToUse, playerName, playerColorHex);
  };

  const handleLeaveRoom = () => {
    setRoomError(null);
    multiplayerClient.leaveRoom();
    if (isOnlineRace) {
      setIsOnlineRace(false);
      engineRef.current?.returnToTitle();
    }
  };

  const handleStartSolo = () => {
    setIsOnlineRace(false);
    engineRef.current?.startGame(mode, trackId);
  };

  const isOnlineHost = Boolean(room && myPlayerId && room.hostId === myPlayerId);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 font-sans text-white">
      {/* Isolated WebGL mount container — never re-rendered by HUD updates */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {phase === 'title' && (
        <TitleModal
          tab={playTab}
          onSelectTab={(nextTab) => {
            setRoomError(null);
            setPlayTab(nextTab);
            if (nextTab === 'online') {
              multiplayerClient.connect();
              multiplayerClient.listRooms();
            }
          }}
          mode={mode}
          onSelectMode={setMode}
          trackId={trackId}
          onSelectTrackId={setTrackId}
          selectedCarId={selectedCarId}
          onSelectCarId={handleSelectCarId}
          onStartSolo={handleStartSolo}
          muted={muted}
          onToggleMute={handleToggleMute}
          playerName={playerName}
          onChangePlayerName={handlePlayerNameChange}
          playerColorHex={playerColorHex}
          onChangePlayerColorHex={handlePlayerColorChange}
          joinCode={joinCode}
          onChangeJoinCode={(c) => {
            setRoomError(null);
            setJoinCode(c);
          }}
          fillWithBots={fillWithBots}
          onChangeFillWithBots={setFillWithBots}
          isPublicRoom={isPublicRoom}
          onChangeIsPublicRoom={setIsPublicRoom}
          publicRooms={publicRooms}
          room={room}
          myPlayerId={myPlayerId}
          roomError={roomError}
          isBusy={isRoomBusy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onRefreshRooms={() => {
            multiplayerClient.connect();
            multiplayerClient.listRooms();
          }}
          onLeaveRoom={handleLeaveRoom}
          onToggleReady={(ready) => multiplayerClient.setReady(ready)}
          onUpdateRoomSettings={(nextMode, nextBots, nextPublic, nextTrackId) =>
            multiplayerClient.updateSettings(nextMode, nextBots, nextPublic, nextTrackId)
          }
          onStartOnlineRace={() => {
            soundEngine.unlock();
            setRoomError(null);
            multiplayerClient.startRace();
          }}
        />
      )}

      {phase === 'playing' && (
        <HudOverlay
          hud={hud}
          mode={mode}
          math={math}
          muted={muted}
          minimapRef={minimapRef}
          onToggleMute={handleToggleMute}
          onTogglePause={() => engineRef.current?.togglePause()}
          onAnswerChoice={(choiceIdx) => engineRef.current?.answerMathChoice(choiceIdx)}
          onActivateSlot={(slotIdx) => engineRef.current?.activateInventorySlot(slotIdx)}
          onMinimapTargetClick={(nx, ny) =>
            engineRef.current?.castTargetedPowerOnMinimap(nx, ny)
          }
          onCancelTargeting={() => engineRef.current?.cancelTargeting()}
        />
      )}

      <PauseOverModal
        phase={phase}
        mode={mode}
        hud={hud}
        isOnline={isOnlineRace}
        isOnlineHost={isOnlineHost}
        localPlayerName={
          room?.members.find((m) => m.id === myPlayerId)?.name ?? playerName
        }
        onResume={() => engineRef.current?.togglePause()}
        onRestart={() => engineRef.current?.startGame(mode, trackId)}
        onTitle={() => {
          setIsOnlineRace(false);
          engineRef.current?.returnToTitle();
        }}
        onReturnToLobby={() => multiplayerClient.returnToLobby()}
        onLeaveOnlineRoom={handleLeaveRoom}
      />
    </div>
  );
}
