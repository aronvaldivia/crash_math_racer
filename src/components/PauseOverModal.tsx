import React from 'react';
import { Home, LogOut, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import type { GameMode, GamePhase, HudSnapshot } from '../game/types';

interface PauseOverModalProps {
  phase: GamePhase;
  mode: GameMode;
  hud: HudSnapshot;
  isOnline: boolean;
  isOnlineHost: boolean;
  localPlayerName: string;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onReturnToLobby?: () => void;
  onLeaveOnlineRoom?: () => void;
}

export const PauseOverModal: React.FC<PauseOverModalProps> = ({
  phase,
  mode,
  hud,
  isOnline,
  isOnlineHost,
  localPlayerName,
  onResume,
  onRestart,
  onTitle,
  onReturnToLobby,
  onLeaveOnlineRoom,
}) => {
  if (phase !== 'paused' && phase !== 'gameover') return null;

  const isVictory = isOnline
    ? hud.winnerName === localPlayerName
    : hud.winnerName === 'TÚ';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="w-full max-w-md rounded-2xl border-2 border-slate-700 bg-slate-950 p-6 shadow-2xl">
        {phase === 'paused' ? (
          <>
            <div className="text-xs font-bold tracking-widest text-sky-400">
              {isOnline ? 'MENÚ EN CARRERA ONLINE' : 'JUEGO EN PAUSA'}
            </div>
            <h2 className="mt-1 text-2xl font-black text-white">
              {isOnline ? 'CARRERA EN CURSO' : 'CIRCUITO DETENIDO'}
            </h2>
            <p className="mt-2 text-xs text-slate-400">
              {isOnline
                ? 'La partida online sigue corriendo en vivo mientras este menú está abierto. Pulsa Continuar para retomar el volante.'
                : 'WASD / Flechas para conducir · Espacio para derrapar · Rompe cajas brillantes y resuelve cálculo mental para activar Nitro, Escudo o Reparación.'}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 py-3 font-black text-slate-950 transition hover:bg-sky-400"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                CONTINUAR [ESC]
              </button>
              {!isOnline && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-3 font-bold text-white transition hover:border-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  REINICIAR CARRERA
                </button>
              )}
              <button
                type="button"
                onClick={isOnline && onLeaveOnlineRoom ? onLeaveOnlineRoom : onTitle}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 py-2.5 text-sm font-bold text-slate-300 transition hover:text-white"
              >
                {isOnline ? <LogOut className="h-4 w-4 text-rose-400" /> : <Home className="h-4 w-4" />}
                {isOnline ? 'ABANDONAR SALA' : 'MENÚ PRINCIPAL'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-amber-400">
              <Trophy className="h-4 w-4" />
              <span>{mode === 'race' ? 'CARRERA FINALIZADA' : 'DERBY COMPLETADO'}</span>
            </div>
            <h2 className="mt-1 text-3xl font-black text-white">
              {isVictory
                ? '¡VICTORIA TOTAL!'
                : `GANADOR: ${hud.winnerName || 'RIVAL'}`}
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="text-[10px] font-bold text-slate-400">PUNTOS</div>
                <div className="font-mono text-2xl font-black text-amber-300 tabular-nums">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="text-[10px] font-bold text-slate-400">
                  ELIMINACIONES
                </div>
                <div className="font-mono text-2xl font-black text-rose-400 tabular-nums">
                  {hud.kills}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="text-[10px] font-bold text-slate-400">
                  RETOS RESUELTOS
                </div>
                <div className="font-mono text-xl font-black text-emerald-400 tabular-nums">
                  {hud.mathSolved}/{hud.mathAttempts}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="text-[10px] font-bold text-slate-400">TIEMPO</div>
                <div className="font-mono text-xl font-black text-sky-400 tabular-nums">
                  {hud.raceElapsed.toFixed(1)}s
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              {isOnline ? (
                <>
                  {isOnlineHost && onReturnToLobby ? (
                    <button
                      type="button"
                      onClick={onReturnToLobby}
                      className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-black text-slate-950 transition hover:bg-amber-300"
                    >
                      <Users className="h-4 w-4" />
                      VOLVER A LA SALA (REVANCHA)
                    </button>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 text-center text-xs font-bold text-sky-300">
                      Esperando a que el anfitrión vuelva a la sala para otra carrera...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onLeaveOnlineRoom ?? onTitle}
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 py-2.5 text-sm font-bold text-slate-300 transition hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                    SALIR DE LA SALA
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onRestart}
                    className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-black text-slate-950 transition hover:bg-amber-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    JUGAR DE NUEVO
                  </button>
                  <button
                    type="button"
                    onClick={onTitle}
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 py-2.5 text-sm font-bold text-slate-300 transition hover:text-white"
                  >
                    <Home className="h-4 w-4" />
                    MENÚ PRINCIPAL
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
